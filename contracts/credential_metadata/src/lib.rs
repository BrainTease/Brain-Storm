#![no_std]
// Test builds need std (panic::catch_unwind); runtime stays no_std.
#[cfg(test)]
extern crate std;

use soroban_sdk::{contract, contractimpl, Address, Bytes, Env, String};

mod types;
pub use types::*;
use brain_storm_shared::{access, ttl, validation as shared_validation};

pub mod linkage;
pub mod validation;
pub use linkage::{
    set_nft_contract, get_credential_nft_link, get_nft_credential, is_linked,
    CredentialNftLink,
};


#[contract]
pub struct CredentialMetadataContract;

#[contractimpl]
impl CredentialMetadataContract {
    pub fn initialize(env: Env, admin: Address) {
        upgrade::initialize_admin(&env, &DataKey::Admin, &admin);
    }

    /// Initialise with NFT contract address for credential↔NFT linkage (Issue #635).
    pub fn initialize_with_nft(env: Env, admin: Address, nft_contract: Address) {
        upgrade::initialize_admin(&env, &DataKey::Admin, &admin);
        linkage::set_nft_contract(&env, nft_contract);
    }

    /// Upgrade the contract WASM (admin only) via the shared upgrade pattern.
    pub fn upgrade(env: Env, admin: Address, new_wasm_hash: soroban_sdk::BytesN<32>) {
        upgrade::upgrade(&env, &DataKey::Admin, &admin, new_wasm_hash);
    }

    /// Issue a credential AND atomically mint a linked NFT (Issue #635).
    ///
    /// Stores the credential metadata and calls the NFT contract cross-contract.
    /// If either operation fails the whole call is rolled back.
    ///
    /// # Returns
    /// The minted NFT ID.
    pub fn issue_with_nft(env: Env, params: IssueWithNftParams) -> u32 {
        let IssueWithNftParams {
            admin,
            credential_id,
            course_name,
            completion_date,
            expiry_timestamp,
            grade,
            ipfs_hash,
            owner,
            course_id,
            instructor,
            royalty_basis,
        } = params;

        access::require_admin(&env, &admin, &DataKey::Admin);

        // Store credential metadata first
        let metadata = MetadataRecord {
            credential_id,
            course_name: course_name.clone(),
            completion_date,
            expiry_timestamp,
            grade,
            ipfs_hash,
        };
        env.storage().persistent().set(&DataKey::Metadata(credential_id), &metadata);
        events::emit_credential_stored(&env, credential_id);

        // Atomically mint linked NFT (rolls back everything on failure)
        linkage::issue_and_mint_nft(
            &env,
            &admin,
            credential_id,
            owner,
            course_id,
            course_name,
            instructor,
            royalty_basis,
        )
    }

    /// Get the NFT link for a credential (Issue #635).
    pub fn get_credential_link(env: Env, credential_id: u64) -> Option<linkage::CredentialNftLink> {
        linkage::get_credential_nft_link(&env, credential_id)
    }

    /// Reverse lookup: get credential ID from NFT ID (Issue #635).
    pub fn get_nft_credential_id(env: Env, nft_id: u32) -> Option<u64> {
        linkage::get_nft_credential(&env, nft_id)
    }

    /// Check whether a credential has a linked NFT (Issue #635).
    pub fn credential_is_linked(env: Env, credential_id: u64) -> bool {
        linkage::is_linked(&env, credential_id)
    }

    pub fn store_metadata(
        env: Env,
        admin: Address,
        credential_id: u64,
        course_name: String,
        completion_date: u64,
        expiry_timestamp: u64,
        grade: String,
        ipfs_hash: String,
    ) {
        access::require_admin(&env, &admin, &DataKey::Admin);

        // Input validation (issue #1666)
        shared_validation::require_valid_course_name(&course_name);
        shared_validation::require_valid_grade(&grade);
        shared_validation::require_valid_ipfs_hash(&ipfs_hash);
        
        // Prevent duplicate issuance (issue #1666)
        assert!(
            !env.storage().persistent().has(&DataKey::Metadata(credential_id)),
            "Credential already issued with this ID"
        );

        let metadata = MetadataRecord {
            credential_id,
            course_name,
            completion_date,
            expiry_timestamp,
            grade,
            ipfs_hash,
        };

        env.storage()
            .persistent()
            .set(&DataKey::Metadata(credential_id), &metadata);

        events::emit_credential_stored(&env, credential_id);
    }

    pub fn update_metadata(
        env: Env,
        admin: Address,
        credential_id: u64,
        course_name: String,
        grade: String,
    ) {
        access::require_admin(&env, &admin, &DataKey::Admin);

        let mut metadata: MetadataRecord = validation::get_metadata_or_panic(&env, credential_id);
        // Shared metadata rules (#1170) — the new values must be valid too, and
        // the stored content pointer an update leaves untouched must still hold.
        validation::validate_metadata_fields(&course_name, &grade, &metadata.ipfs_hash);

        let history_count: u32 = env
            .storage()
            .persistent()
            .get(&DataKey::HistoryCount(credential_id))
            .unwrap_or(0);

        let history_entry = MetadataHistoryEntry {
            credential_id,
            course_name: metadata.course_name.clone(),
            grade: metadata.grade.clone(),
            recorded_at: env.ledger().timestamp(),
        };

        env.storage().persistent().set(
            &DataKey::MetadataHistory(credential_id, history_count),
            &history_entry,
        );
        env.storage()
            .persistent()
            .set(&DataKey::HistoryCount(credential_id), &(history_count + 1));

        metadata.course_name = course_name;
        metadata.grade = grade;

        env.storage()
            .persistent()
            .set(&DataKey::Metadata(credential_id), &metadata);

        events::emit_credential_updated(&env, credential_id);
    }

    pub fn get_metadata(env: Env, credential_id: u64) -> Option<MetadataRecord> {
        env.storage()
            .persistent()
            .get(&DataKey::Metadata(credential_id))
    }

    pub fn is_expired(env: Env, credential_id: u64) -> bool {
        let metadata = Self::get_metadata(env.clone(), credential_id);
        match metadata {
            Some(record) => shared_validation::is_expired(
                &env,
                record.expiry_timestamp,
                ttl::DEFAULT_GRACE_PERIOD_SECONDS,
            ),
            None => false,
        }
    }

    pub fn is_valid(env: Env, credential_id: u64) -> bool {
        let metadata = Self::get_metadata(env.clone(), credential_id);
        match metadata {
            Some(record) => shared_validation::is_valid(
                &env,
                record.expiry_timestamp,
                ttl::DEFAULT_GRACE_PERIOD_SECONDS,
            ),
            None => false,
        }
    }

    pub fn can_renew(env: Env, credential_id: u64) -> bool {
        validation::is_renewable(&env, credential_id, ttl::DEFAULT_GRACE_PERIOD_SECONDS)
    }

    pub fn renew_credential(
        env: Env,
        admin: Address,
        credential_id: u64,
        new_expiry_timestamp: u64,
    ) {
        access::require_admin(&env, &admin, &DataKey::Admin);

        let mut metadata: MetadataRecord = validation::get_metadata_or_panic(&env, credential_id);

        assert!(
            Self::can_renew(env.clone(), credential_id),
            "Credential not eligible for renewal"
        );

        validation::validate_future_timestamp(&env, new_expiry_timestamp);

        metadata.expiry_timestamp = new_expiry_timestamp;

        env.storage()
            .persistent()
            .set(&DataKey::Metadata(credential_id), &metadata);

        events::emit_credential_renewed(&env, credential_id);
    }

    pub fn emit_expiry_event(env: Env, credential_id: u64) {
        events::emit_credential_expired(&env, credential_id);
    }

    pub fn store_metadata_hash(env: Env, admin: Address, credential_id: u64, hash: Bytes) {
        access::require_admin(&env, &admin, &DataKey::Admin);

        env.storage()
            .persistent()
            .set(&DataKey::MetadataHash(credential_id), &hash);
    }

    pub fn verify_metadata_hash(env: Env, credential_id: u64, hash: Bytes) -> bool {
        let stored_hash: Option<Bytes> = env
            .storage()
            .persistent()
            .get(&DataKey::MetadataHash(credential_id));
        match stored_hash {
            Some(h) => h == hash,
            None => false,
        }
    }

    // ── Compact / reduced-footprint storage (#1010) ───────────────────────────

    /// Store a compact metadata record: only a 32-byte content hash and two
    /// u64 timestamps.  All human-readable fields live off-chain (IPFS / CAS)
    /// and are authenticated by `content_hash`.
    ///
    /// Storage cost per entry is ≈ 56 bytes vs ≈ 150–400 bytes for the full
    /// `MetadataRecord`, giving a measurable reduction in Soroban rent.
    pub fn store_compact_metadata(
        env: Env,
        admin: Address,
        credential_id: u64,
        content_hash: soroban_sdk::BytesN<32>,
        issued_at: u64,
        expiry_timestamp: u64,
    ) {
        access::require_admin(&env, &admin, &DataKey::Admin);

        let record = CompactMetadataRecord {
            credential_id,
            content_hash,
            issued_at,
            expiry_timestamp,
        };
        env.storage()
            .persistent()
            .set(&DataKey::CompactMeta(credential_id), &record);
        events::emit_compact_metadata_stored(&env, credential_id);
    }

    /// Retrieve the compact record for a credential, if present.
    pub fn get_compact_metadata(
        env: Env,
        credential_id: u64,
    ) -> Option<CompactMetadataRecord> {
        env.storage()
            .persistent()
            .get(&DataKey::CompactMeta(credential_id))
    }

    /// Verify a compact credential's content hash.
    /// Returns `true` when the supplied hash matches the stored hash.
    pub fn verify_compact_hash(
        env: Env,
        credential_id: u64,
        hash: soroban_sdk::BytesN<32>,
    ) -> bool {
        let stored: Option<CompactMetadataRecord> = env
            .storage()
            .persistent()
            .get(&DataKey::CompactMeta(credential_id));
        match stored {
            Some(r) => r.content_hash == hash,
            None => false,
        }
    }

    /// Check whether the compact credential has expired.
    pub fn is_compact_expired(env: Env, credential_id: u64) -> bool {
        let stored: Option<CompactMetadataRecord> = env
            .storage()
            .persistent()
            .get(&DataKey::CompactMeta(credential_id));
        match stored {
            Some(r) => {
                r.expiry_timestamp != 0
                    && shared_validation::is_expired(
                        &env,
                        r.expiry_timestamp,
                        ttl::DEFAULT_GRACE_PERIOD_SECONDS,
                    )
            }
            None => false,
        }
    }

    /// Migration helper: read an existing full `MetadataRecord` and write it
    /// back as a `CompactMetadataRecord` (storing only the derived 32-byte hash
    /// of the ipfs_hash field and the timestamps).  The full record is **not**
    /// deleted so that callers that still depend on `get_metadata` continue to
    /// work unchanged.
    ///
    /// This lets the chain migrate entries incrementally; new writes should
    /// prefer `store_compact_metadata` directly.
    pub fn migrate_to_compact(
        env: Env,
        admin: Address,
        credential_id: u64,
        content_hash: soroban_sdk::BytesN<32>,
    ) {
        access::require_admin(&env, &admin, &DataKey::Admin);

        let full: MetadataRecord = validation::get_metadata_or_panic(&env, credential_id);

        let compact = CompactMetadataRecord {
            credential_id,
            content_hash,
            issued_at: full.completion_date,
            expiry_timestamp: full.expiry_timestamp,
        };
        env.storage()
            .persistent()
            .set(&DataKey::CompactMeta(credential_id), &compact);
        events::emit_compact_metadata_migrated(&env, credential_id);
    }

    pub fn get_metadata_history(
        env: Env,
        credential_id: u64,
        index: u32,
    ) -> Option<MetadataHistoryEntry> {
        env.storage()
            .persistent()
            .get(&DataKey::MetadataHistory(credential_id, index))
    }

    pub fn get_history_count(env: Env, credential_id: u64) -> u32 {
        env.storage()
            .persistent()
            .get(&DataKey::HistoryCount(credential_id))
            .unwrap_or(0)
    }

    /// Extend the TTL of the instance storage entry (admin-only).
    ///
    /// Uses the shared TTL helpers so every contract applies the same
    /// bump policy. Storage layout is unchanged.
    pub fn bump_instance_ttl(env: Env, admin: Address) {
        access::require_admin(&env, &admin, &DataKey::Admin);
        ttl::bump_instance(&env);
    }

    /// Extend the TTL of a credential's persistent metadata entry (admin-only).
    ///
    /// No-op when the credential does not exist. Storage layout is unchanged.
    pub fn bump_metadata_ttl(env: Env, admin: Address, credential_id: u64) {
        access::require_admin(&env, &admin, &DataKey::Admin);
        let key = DataKey::Metadata(credential_id);
        if env.storage().persistent().has(&key) {
            ttl::bump_persistent(&env, &key);
        }
    }
}

#[cfg(test)]
mod tests;

#[cfg(test)]
mod validation_tests;
