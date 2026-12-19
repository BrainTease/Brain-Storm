//! #1690: Negative and authorization tests for the scholarship fund.
//!
//! `mock_all_auths` is used only to get the fixture into a known state (admin
//! and applicants can authorise their own calls). Every authorisation check
//! that is under test is then exercised with a caller whose *auth* succeeds but
//! whose *role* is wrong, so the assertion pins the exact role-check message
//! rather than a generic auth failure.

#![cfg(test)]

use crate::{ApplicationStatus, ScholarshipFundContract, ScholarshipFundContractClient};
use soroban_sdk::{testutils::Address as _, Address, Env};

struct Fixture {
    env: Env,
    client: ScholarshipFundContractClient<'static>,
    admin: Address,
    stranger: Address,
}

fn setup() -> Fixture {
    let env = Env::default();
    env.mock_all_auths();
    let id = env.register_contract(None, ScholarshipFundContract);
    let client = ScholarshipFundContractClient::new(&env, &id);
    let admin = Address::generate(&env);
    let stranger = Address::generate(&env);
    client.initialize(&admin);
    Fixture {
        env,
        client,
        admin,
        stranger,
    }
}

/// Creates one pending application and returns its id.
fn pending_application(f: &Fixture) -> u64 {
    let student = Address::generate(&f.env);
    f.client.apply_for_scholarship(&student, &100)
}

// ---- Admin-only entry points: non-admin callers must be rejected ----

#[test]
#[should_panic(expected = "Unauthorized: admin required")]
fn approve_rejects_non_admin_caller() {
    let f = setup();
    let app = pending_application(&f);
    f.client.approve_application(&f.stranger, &app);
}

#[test]
#[should_panic(expected = "Unauthorized: admin required")]
fn reject_rejects_non_admin_caller() {
    let f = setup();
    let app = pending_application(&f);
    f.client.reject_application(&f.stranger, &app);
}

#[test]
#[should_panic(expected = "Unauthorized: admin required")]
fn distribute_rejects_non_admin_caller() {
    let f = setup();
    let app = pending_application(&f);
    f.client.donate(&f.stranger, &500);
    f.client.approve_application(&f.admin, &app);
    f.client.distribute_scholarship(&f.stranger, &app);
}

#[test]
fn non_admin_rejection_leaves_application_pending() {
    let f = setup();
    let app = pending_application(&f);

    let res = f.client.try_approve_application(&f.stranger, &app);
    assert!(res.is_err());

    let stored = f.client.get_application(&app).unwrap();
    assert_eq!(stored.status, ApplicationStatus::Pending);
}

#[test]
fn non_admin_rejection_does_not_move_funds() {
    let f = setup();
    f.client.donate(&f.stranger, &500);
    let app = pending_application(&f);
    f.client.approve_application(&f.admin, &app);

    let res = f.client.try_distribute_scholarship(&f.stranger, &app);
    assert!(res.is_err());

    assert_eq!(f.client.get_fund_balance(), 500);
    let stored = f.client.get_application(&app).unwrap();
    assert_eq!(stored.status, ApplicationStatus::Approved);
}

// ---- Invalid state transitions ----

#[test]
#[should_panic(expected = "Application already processed")]
fn approve_twice_is_rejected() {
    let f = setup();
    let app = pending_application(&f);
    f.client.approve_application(&f.admin, &app);
    f.client.approve_application(&f.admin, &app);
}

#[test]
#[should_panic(expected = "Application already processed")]
fn reject_after_approval_is_rejected() {
    let f = setup();
    let app = pending_application(&f);
    f.client.approve_application(&f.admin, &app);
    f.client.reject_application(&f.admin, &app);
}

#[test]
#[should_panic(expected = "Application not approved")]
fn distribute_pending_application_is_rejected() {
    let f = setup();
    f.client.donate(&f.stranger, &500);
    let app = pending_application(&f);
    f.client.distribute_scholarship(&f.admin, &app);
}

#[test]
#[should_panic(expected = "Application not found")]
fn approve_unknown_application_is_rejected() {
    let f = setup();
    f.client.approve_application(&f.admin, &999);
}

#[test]
#[should_panic(expected = "Insufficient fund balance")]
fn distribute_without_funds_is_rejected() {
    let f = setup();
    let app = pending_application(&f);
    f.client.approve_application(&f.admin, &app);
    f.client.distribute_scholarship(&f.admin, &app);
}

// ---- Input validation on public entry points ----

#[test]
#[should_panic(expected = "Donation must be positive")]
fn zero_donation_is_rejected() {
    let f = setup();
    f.client.donate(&f.stranger, &0);
}

#[test]
#[should_panic(expected = "Donation must be positive")]
fn negative_donation_is_rejected() {
    let f = setup();
    f.client.donate(&f.stranger, &-1);
}

#[test]
fn rejected_donation_does_not_change_balance_or_donor_total() {
    let f = setup();
    f.client.donate(&f.stranger, &250);

    let bad = f.client.try_donate(&f.stranger, &-5);
    assert!(bad.is_err());

    assert_eq!(f.client.get_fund_balance(), 250);
    assert_eq!(f.client.get_donor_total(&f.stranger), 250);
}
