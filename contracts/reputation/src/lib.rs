#![no_std]
#![allow(clippy::needless_pass_by_value)] // Soroban SDK types like Address are Copy
use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short, Address, Env, Symbol, Vec,
};

use brain_storm_shared::{access, events, upgrade, storage_helpers};

mod reputation;

#[contracttype]
pub enum DataKey {
    Admin,
    Reputation(Address),
    ReputationHistory(Address, u32),
    ReputationHistoryCount(Address),
    DecayConfig,
    TotalReputation,
    Leaderboard,
    AuthorizedCaller(Address), // #657: authorized Market/Escrow callers
}

#[contracttype]
#[derive(Clone)]
pub struct ReputationRecord {
    pub user: Address,
    pub score: i128,
    pub level: u32,
    pub last_updated: u32,
    pub total_updates: u32,
}

#[contracttype]
#[derive(Clone)]
pub struct ReputationUpdate {
    pub timestamp: u64,
    pub score_change: i128,
    pub reason: Symbol,
    pub course_id: Option<u64>,
}

#[contracttype]
#[derive(Clone)]
pub struct DecayConfig {
    pub enabled: bool,
    pub decay_rate: i128,
    pub decay_interval: u32,
}

const REP_UPDATE: Symbol = symbol_short!("rep_upd");
const REP_DECAY: Symbol = symbol_short!("rep_dcy");
const REP_REWARD: Symbol = symbol_short!("rep_rwd");
const REP_SLASH: Symbol = symbol_short!("rep_slsh");

#[contract]
pub struct ReputationContract;

#[contractimpl]
impl ReputationContract {
    /// Initialize the contract with an admin address.
    ///
    /// # Invariants Enforced
    ///
    /// - **Single Initialization**: Can only be called once; subsequent calls panic with "Already initialized".
    /// - **Admin Authorization**: The admin must provide cryptographic proof via `require_auth()`.
    /// - **Initial State**: Sets default decay config (enabled, rate=-1, interval=1000) and total reputation to 0.
    /// - **Atomic Operation**: All state is initialized in a single operation; no partial states.
    pub fn initialize(env: Env, admin: Address) {
        upgrade::initialize(&env, &DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::DecayConfig, &DecayConfig {
            enabled: true,
            decay_rate: -1,
            decay_interval: 1000,
        });
        env.storage().instance().set(&DataKey::TotalReputation, &0_i128);
    }

    /// Return the current contract version (shared upgrade pattern).
    pub fn version(env: Env) -> u32 {
        upgrade::version(&env)
    }

    /// Upgrade the contract to a new version (admin-only, shared upgrade pattern).
    pub fn upgrade(env: Env, admin: Address, new_version: u32) {
        upgrade::upgrade(&env, &DataKey::Admin, &admin, new_version);
    }

    pub fn get_admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }

    // ── #657: Authorized-caller management ───────────────────────────────────

    /// Grant an address (e.g. Market or Escrow contract) permission to update scores.
    ///
    /// # Invariants Enforced
    ///
    /// - **Admin-Only**: Only the contract admin may grant authorization.
    /// - **Authorization Requirement**: The admin must provide cryptographic proof via `require_auth()`.
    /// - **Persistence**: Once granted, authorization persists until revoked.
    /// - **Event Emission**: Emits an event for external systems to track authorization grants.
    pub fn add_authorized_caller(env: Env, admin: Address, caller: Address) {
        reputation::add_authorized_caller(&env, &admin, &caller);
    }

    /// Revoke a previously authorized caller.
    ///
    /// # Invariants Enforced
    ///
    /// - **Admin-Only**: Only the contract admin may revoke authorization.
    /// - **Authorization Requirement**: The admin must provide cryptographic proof via `require_auth()`.
    /// - **Idempotent**: Revoking a non-existent authorization has no effect.
    /// - **Event Emission**: Emits an event for external systems to track authorization revocations.
    pub fn remove_authorized_caller(env: Env, admin: Address, caller: Address) {
        reputation::remove_authorized_caller(&env, &admin, &caller);
    }

    pub fn is_authorized_caller(env: Env, caller: Address) -> bool {
        reputation::is_authorized(&env, &caller)
    }

    // ── #657: Slashing ───────────────────────────────────────────────────────

    /// Slash `amount` from `user`'s reputation (callable by admin or authorized callers).
    ///
    /// # Invariants Enforced
    ///
    /// - **Authorized-Only**: Only the admin or authorized callers may slash reputation.
    /// - **Authorization Requirement**: The caller must provide cryptographic proof via `require_auth()`.
    /// - **Non-Negative Final Score**: Score is clamped to zero; slashing cannot produce a negative score.
    /// - **Level Recalculation**: User's level is recalculated based on the new score.
    /// - **Timestamp Update**: The reputation record's `last_updated` is refreshed.
    /// - **Event Emission**: Emits an event with the user, amount, and reason for auditability.
    pub fn slash(env: Env, caller: Address, user: Address, amount: i128, reason: Symbol) {
        reputation::slash(&env, &caller, &user, amount, reason);
        events::emit(&env, REP_SLASH, (user, amount, reason));
    }

    // ── Core scoring (authorized-caller gated) ───────────────────────────────

    pub fn update_reputation(
        env: Env,
        caller: Address,
        user: Address,
        score_change: i128,
        reason: Symbol,
        course_id: Option<u64>,
    ) {
        caller.require_auth();
        assert!(reputation::is_authorized(&env, &caller), "Unauthorized caller");

        let current_ledger = env.ledger().sequence();
        let mut rep = env.storage().persistent()
            .get(&DataKey::Reputation(user.clone()))
            .unwrap_or(ReputationRecord {
                user: user.clone(),
                score: 0,
                level: 1,
                last_updated: current_ledger,
                total_updates: 0,
            });

        reputation::apply_decay_internal(&env, &mut rep, current_ledger);

        rep.score = rep.score.checked_add(score_change).expect("overflow");
        rep.score = rep.score.max(0);
        rep.last_updated = current_ledger;
        rep.total_updates = rep.total_updates.checked_add(1).expect("overflow");
        rep.level = reputation::calculate_level(rep.score);

        env.storage().persistent().set(&DataKey::Reputation(user.clone()), &rep);

        let count: u32 = env.storage().persistent()
            .get(&DataKey::ReputationHistoryCount(user.clone()))
            .unwrap_or(0);
        env.storage().persistent().set(
            &DataKey::ReputationHistory(user.clone(), count),
            &ReputationUpdate {
                timestamp: env.ledger().timestamp(),
                score_change,
                reason: reason.clone(),
                course_id,
            },
        );
        env.storage().persistent().set(&DataKey::ReputationHistoryCount(user.clone()), &(count + 1));

        let mut total: i128 = env.storage().instance().get(&DataKey::TotalReputation).unwrap_or(0);
        total = total.checked_add(score_change).expect("overflow");
        env.storage().instance().set(&DataKey::TotalReputation, &total);

        Self::update_leaderboard(&env, user.clone());

        events::emit(&env, REP_UPDATE, (user, score_change, reason));
    }

    pub fn get_reputation(env: Env, user: Address) -> i128 {
        match env.storage().persistent().get::<DataKey, ReputationRecord>(&DataKey::Reputation(user)) {
            Some(mut rep) => {
                reputation::apply_decay_internal(&env, &mut rep, env.ledger().sequence());
                rep.score
            }
            None => 0,
        }
    }

    pub fn get_reputation_record(env: Env, user: Address) -> Option<ReputationRecord> {
        env.storage().persistent().get(&DataKey::Reputation(user))
    }

    pub fn get_reputation_level(env: Env, user: Address) -> u32 {
        reputation::calculate_level(Self::get_reputation(env, user))
    }

    pub fn apply_decay(env: Env, caller: Address, user: Address) {
        caller.require_auth();
        assert!(reputation::is_authorized(&env, &caller), "Unauthorized caller");

        let current_ledger = env.ledger().sequence();
        let mut rep: ReputationRecord = env.storage().persistent()
            .get(&DataKey::Reputation(user.clone()))
            .expect("User has no reputation record");

        let old_score = rep.score;
        reputation::apply_decay_internal(&env, &mut rep, current_ledger);

        if old_score != rep.score {
            env.storage().persistent().set(&DataKey::Reputation(user.clone()), &rep);
            let decay_amount = rep.score - old_score;

            let count: u32 = env.storage().persistent()
                .get(&DataKey::ReputationHistoryCount(user.clone()))
                .unwrap_or(0);
            env.storage().persistent().set(
                &DataKey::ReputationHistory(user.clone(), count),
                &ReputationUpdate {
                    timestamp: env.ledger().timestamp(),
                    score_change: decay_amount,
                    reason: symbol_short!("decay"),
                    course_id: None,
                },
            );
            env.storage().persistent().set(&DataKey::ReputationHistoryCount(user.clone()), &(count + 1));

            let mut total: i128 = env.storage().instance().get(&DataKey::TotalReputation).unwrap_or(0);
            total = total.checked_add(decay_amount).expect("overflow");
            env.storage().instance().set(&DataKey::TotalReputation, &total);

            events::emit(&env, REP_DECAY, (user, decay_amount));
        }
    }

    /// Set the decay configuration for reputation (admin-only).
    ///
    /// # Invariants Enforced
    ///
    /// - **Admin-Only**: Only the contract admin may modify decay configuration.
    /// - **Authorization Requirement**: The admin must provide cryptographic proof via `require_auth()`.
    /// - **Atomic Update**: The entire decay config is updated in a single operation.
    /// - **Effect on Future Decays**: Changes take effect immediately but only apply to future decay calculations.
    pub fn set_decay_config(env: Env, admin: Address, enabled: bool, decay_rate: i128, decay_interval: u32) {
        access::require_admin(&env, &admin, &DataKey::Admin);
        env.storage().instance().set(&DataKey::DecayConfig, &DecayConfig { enabled, decay_rate, decay_interval });
    }

    pub fn get_decay_config(env: Env) -> DecayConfig {
        env.storage().instance().get(&DataKey::DecayConfig).unwrap_or(DecayConfig {
            enabled: false,
            decay_rate: 0,
            decay_interval: 1000,
        })
    }

    pub fn claim_reputation_reward(env: Env, user: Address) {
        user.require_auth();
        let level = reputation::calculate_level(Self::get_reputation(env.clone(), user.clone()));
        let reward_amount = (level as i128) * 10;
        events::emit(&env, REP_REWARD, (user, reward_amount));
    }

    pub fn verify_reputation_threshold(env: Env, user: Address, min_score: i128) -> bool {
        Self::get_reputation(env, user) >= min_score
    }

    pub fn verify_reputation_level(env: Env, user: Address, min_level: u32) -> bool {
        Self::get_reputation_level(env, user) >= min_level
    }

    pub fn get_reputation_history(env: Env, user: Address, start_index: u32, limit: u32) -> Vec<ReputationUpdate> {
        let count: u32 = env.storage().persistent()
            .get(&DataKey::ReputationHistoryCount(user.clone()))
            .unwrap_or(0);
        let mut history = Vec::new(&env);
        let end = start_index.saturating_add(limit).min(count);
        for i in start_index..end {
            if let Some(u) = env.storage().persistent().get(&DataKey::ReputationHistory(user.clone(), i)) {
                history.push_back(u);
            }
        }
        history
    }

    pub fn get_total_reputation(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::TotalReputation).unwrap_or(0)
    }

    pub fn get_leaderboard(env: Env, limit: u32) -> Vec<ReputationRecord> {
        let users: Vec<Address> = env.storage().instance()
            .get(&DataKey::Leaderboard)
            .unwrap_or_else(|| Vec::new(&env));

        let mut records: Vec<ReputationRecord> = Vec::new(&env);
        for user in users.iter() {
            if let Some(rec) = env.storage().persistent().get(&DataKey::Reputation(user.clone())) {
                records.push_back(rec);
            }
        }

        let len = records.len();
        for i in 1..len {
            let mut j = i;
            while j > 0 {
                let a = records.get(j - 1).unwrap().score;
                let b = records.get(j).unwrap().score;
                if a < b {
                    let tmp_a = records.get(j - 1).unwrap();
                    let tmp_b = records.get(j).unwrap();
                    records.set(j - 1, tmp_b);
                    records.set(j, tmp_a);
                    j -= 1;
                } else {
                    break;
                }
            }
        }

        let mut result: Vec<ReputationRecord> = Vec::new(&env);
        for i in 0..len.min(limit) {
            result.push_back(records.get(i).unwrap());
        }
        result
    }

    fn update_leaderboard(env: &Env, user: Address) {
        let mut users: Vec<Address> = env.storage().instance()
            .get(&DataKey::Leaderboard)
            .unwrap_or_else(|| Vec::new(env));
        if !users.iter().any(|u| u == user) {
            users.push_back(user);
            env.storage().instance().set(&DataKey::Leaderboard, &users);
        }
    }
}

#[cfg(test)]
mod tests;
