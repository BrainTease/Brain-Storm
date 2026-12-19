//! #1692: Cross-contract integration tests covering failure paths.
//!
//! Flows:
//! - escrow + token: funding and release around token balance failures.
//! - certificate + registry: verification set in the registry, certificate issued
//!   and revoked, with each contract's failure modes checked.
//!
//! The contracts do not call each other directly (the escrow balance check is a
//! placeholder), so these tests sequence both contracts in one shared `Env` and
//! assert that a failure in one leaves the other's state intact.

mod common;

use brain_storm_certificate::{CertificateContract, CertificateContractClient};
use brain_storm_escrow::EscrowError;
use brain_storm_token::TokenError;
use common::ContractFixture;
use registry::{RegistryContract, RegistryContractClient, VerificationLevel};
use soroban_sdk::{symbol_short, testutils::Address as _, Address, Env, String};

// ---------------------------------------------------------------------------
// escrow + token
// ---------------------------------------------------------------------------

#[test]
fn escrow_fund_by_non_client_is_rejected_and_does_not_consume_funding() {
    let f = ContractFixture::new();
    let stranger = Address::generate(&f.env);
    let id = f.escrow.create_escrow(&f.buyer, &f.seller, &250).unwrap();

    assert!(f.escrow.try_fund_escrow(&id, &stranger, &250).is_err());

    // The rejected attempt must not mark the escrow as funded: the real client can still fund it.
    f.escrow.fund_escrow(&id, &f.buyer, &250).unwrap();
}

#[test]
fn escrow_double_fund_returns_exact_error() {
    let f = ContractFixture::new();
    let id = f.escrow.create_escrow(&f.buyer, &f.seller, &250).unwrap();
    f.escrow.fund_escrow(&id, &f.buyer, &250).unwrap();

    assert_eq!(
        f.escrow.try_fund_escrow(&id, &f.buyer, &250),
        Err(Ok(EscrowError::EscrowAlreadyFunded))
    );
}

#[test]
fn escrow_operations_on_unknown_id_return_not_found() {
    let f = ContractFixture::new();

    assert_eq!(
        f.escrow.try_fund_escrow(&999, &f.buyer, &10),
        Err(Ok(EscrowError::EscrowNotFound))
    );
}

#[test]
fn escrow_release_by_non_client_is_rejected_and_leaves_agent_unpaid() {
    let f = ContractFixture::new();
    let stranger = Address::generate(&f.env);
    let id = f.escrow.create_escrow(&f.buyer, &f.seller, &250).unwrap();
    f.escrow.fund_escrow(&id, &f.buyer, &250).unwrap();

    assert!(f.escrow.try_release_escrow(&id, &stranger).is_err());

    // The rightful client can still release afterwards.
    f.escrow.release_escrow(&id, &f.buyer).unwrap();
}

#[test]
fn zero_amount_escrow_funding_is_rejected() {
    let f = ContractFixture::new();
    let id = f.escrow.create_escrow(&f.buyer, &f.seller, &250).unwrap();

    assert!(f.escrow.try_fund_escrow(&id, &f.buyer, &0).is_err());
}

#[test]
fn token_transfer_failure_does_not_change_supply_or_balances_in_escrow_flow() {
    let f = ContractFixture::new();
    let id = f.escrow.create_escrow(&f.buyer, &f.seller, &250).unwrap();

    // The buyer holds nothing yet, so moving tokens out of their account must fail.
    assert_eq!(
        f.token.try_transfer(&f.buyer, &f.seller, &1),
        Err(Ok(TokenError::InsufficientBalance))
    );

    assert_eq!(f.token.total_supply().unwrap(), 10_000);
    assert_eq!(f.token.balance(&f.buyer).unwrap(), 0);
    assert_eq!(f.token.balance(&f.seller).unwrap(), 0);

    // The escrow record is still usable after the failed token call.
    f.escrow.fund_escrow(&id, &f.buyer, &250).unwrap();
}

#[test]
fn token_self_transfer_in_flow_does_not_inflate_supply() {
    let f = ContractFixture::new();
    f.token.transfer(&f.admin, &f.buyer, &1_000).unwrap();

    f.token.transfer(&f.buyer, &f.buyer, &400).unwrap();

    assert_eq!(f.token.balance(&f.buyer).unwrap(), 1_000);
    assert_eq!(f.token.total_supply().unwrap(), 10_000);
}

// ---------------------------------------------------------------------------
// certificate + registry
// ---------------------------------------------------------------------------

struct CertFixture<'a> {
    env: Env,
    certificate: CertificateContractClient<'a>,
    registry: RegistryContractClient<'a>,
    admin: Address,
    learner: Address,
}

fn cert_fixture() -> CertFixture<'static> {
    let env = Env::default();
    env.mock_all_auths();

    let admin = Address::generate(&env);
    let learner = Address::generate(&env);

    let cert_id = env.register_contract(None, CertificateContract);
    let certificate = CertificateContractClient::new(&env, &cert_id);
    certificate.initialize(&admin);

    let reg_id = env.register_contract(None, RegistryContract);
    let registry = RegistryContractClient::new(&env, &reg_id);
    registry.initialize(&admin);

    CertFixture {
        env,
        certificate,
        registry,
        admin,
        learner,
    }
}

fn metadata(env: &Env) -> String {
    String::from_str(env, "https://example.com/certificates/1")
}

#[test]
fn verified_learner_receives_certificate_and_both_states_agree() {
    let f = cert_fixture();
    f.registry
        .set_verification_level(&f.admin, &f.learner, &VerificationLevel::Advanced);

    let id = f.certificate.mint_certificate(
        &f.admin,
        &f.learner,
        &symbol_short!("rust101"),
        &metadata(&f.env),
    );

    assert_eq!(
        f.registry.get_verification_level(&f.learner),
        VerificationLevel::Advanced
    );
    assert!(f.certificate.is_valid(&id));
    assert_eq!(f.certificate.count_certificates(&f.learner), 1);
}

#[test]
fn non_curator_cannot_set_verification_level() {
    let f = cert_fixture();
    let stranger = Address::generate(&f.env);

    assert!(f
        .registry
        .try_set_verification_level(&stranger, &f.learner, &VerificationLevel::Expert)
        .is_err());

    assert_eq!(
        f.registry.get_verification_level(&f.learner),
        VerificationLevel::Unverified
    );
}

#[test]
fn paused_registry_blocks_verification_changes() {
    let f = cert_fixture();
    f.registry.pause(&f.admin);

    assert!(f
        .registry
        .try_set_verification_level(&f.admin, &f.learner, &VerificationLevel::Basic)
        .is_err());

    f.registry.unpause(&f.admin);
    f.registry
        .set_verification_level(&f.admin, &f.learner, &VerificationLevel::Basic);
    assert_eq!(
        f.registry.get_verification_level(&f.learner),
        VerificationLevel::Basic
    );
}

#[test]
fn non_admin_cannot_issue_certificate() {
    let f = cert_fixture();
    let stranger = Address::generate(&f.env);

    assert!(f
        .certificate
        .try_mint_certificate(
            &stranger,
            &f.learner,
            &symbol_short!("rust101"),
            &metadata(&f.env),
        )
        .is_err());

    assert_eq!(f.certificate.count_certificates(&f.learner), 0);
}

#[test]
#[should_panic(expected = "Certificate already issued for this recipient and course")]
fn duplicate_issuance_for_same_course_is_rejected() {
    let f = cert_fixture();
    let course = symbol_short!("rust101");
    f.certificate
        .mint_certificate(&f.admin, &f.learner, &course, &metadata(&f.env));
    f.certificate
        .mint_certificate(&f.admin, &f.learner, &course, &metadata(&f.env));
}

#[test]
#[should_panic(expected = "URI length must be between 10 and 256 characters")]
fn too_short_metadata_uri_is_rejected() {
    let f = cert_fixture();
    let short = String::from_str(&f.env, "http://x");
    f.certificate
        .mint_certificate(&f.admin, &f.learner, &symbol_short!("rust101"), &short);
}

#[test]
fn revoking_certificate_does_not_change_verification_level() {
    let f = cert_fixture();
    f.registry
        .set_verification_level(&f.admin, &f.learner, &VerificationLevel::Advanced);
    let id = f.certificate.mint_certificate(
        &f.admin,
        &f.learner,
        &symbol_short!("rust101"),
        &metadata(&f.env),
    );

    f.certificate
        .revoke_certificate(&f.admin, &id, &String::from_str(&f.env, "issued in error"));

    assert!(f.certificate.is_revoked(&id));
    assert!(!f.certificate.is_valid(&id));
    assert_eq!(
        f.registry.get_verification_level(&f.learner),
        VerificationLevel::Advanced
    );
}
