# Shared Test Helpers Guide (Issue #1668)

This document describes the standardized test utilities available in `contracts/shared/src/test_helpers.rs` for reducing boilerplate and maintaining consistent test patterns across all contract crates.

## Overview

Previously, each contract crate had its own boilerplate for setting up test environments. Issue #1668 consolidates these patterns into reusable helpers to:

- Reduce per-crate copy-paste code
- Ensure consistent test environment setup
- Provide common assertion and invariant helpers
- Enable faster test development

## Basic Usage

### Single Admin Setup

```rust
use brain_storm_shared::test_helpers::{TestContext, setup_env, generate_address};

#[test]
fn test_basic_contract_initialization() {
    let ctx = TestContext::new();
    let id = ctx.env.register_contract(None, MyContract);
    let client = MyContractClient::new(&ctx.env, &id);
    client.initialize(&ctx.admin);
    // Test logic here
}
```

### Multiple Accounts

```rust
use brain_storm_shared::test_helpers::TestContext;

#[test]
fn test_multi_user_scenario() {
    let ctx = TestContext::new();
    let user1 = ctx.account();
    let user2 = ctx.account();
    let user3 = ctx.account();
    
    // All are distinct addresses
    // Test logic here
}
```

### Bulk Account Creation

```rust
use brain_storm_shared::test_helpers::TestContext;

#[test]
fn test_many_accounts() {
    let ctx = TestContext::new();
    let accounts = ctx.accounts(100);
    
    assert_eq!(accounts.len(), 100);
    // All accounts are distinct
}
```

## Contract Setup Helpers

The `contract_setup` module provides common initialization patterns:

### Basic Setup

```rust
use brain_storm_shared::test_helpers::contract_setup;

#[test]
fn test_with_basic_setup() {
    let (env, admin) = contract_setup::basic_setup();
    
    // env is a Soroban test environment with auth mocked
    // admin is a pre-generated address
}
```

### Multi-Account Setup

```rust
use brain_storm_shared::test_helpers::contract_setup;

#[test]
fn test_with_multi_accounts() {
    let (env, admins, users) = contract_setup::multi_account_setup(2, 10);
    
    // env is ready for testing
    // admins: Vec<Address> with 2 addresses
    // users: Vec<Address> with 10 addresses
}
```

## Assertion Helpers

The `assertions` module provides common test checks:

### Invariant Preservation

```rust
use brain_storm_shared::test_helpers::assertions::assert_invariants_preserved;

#[test]
fn test_balances_preserved() {
    let before = vec![1000, 500, 300];
    // Execute some operation
    let after = vec![1200, 400, 200]; // sum still 2000
    
    assert_invariants_preserved(&before, &after);
}
```

### No Duplicates Check

```rust
use brain_storm_shared::test_helpers::assertions::assert_no_duplicates;

#[test]
fn test_distinct_addresses() {
    let ctx = TestContext::new();
    let accounts = ctx.accounts(5);
    
    assert_no_duplicates(&accounts);
}
```

## Property Testing

For contracts that use `proptest`, the shared `prop` module provides common strategies and invariant checkers:

```rust
#[cfg(feature = "proptest")]
mod prop_tests {
    use super::*;
    use brain_storm_shared::test_helpers::prop::*;

    #[test]
    fn test_amounts_never_overflow() {
        proptest!(|(amounts in proptest::collection::vec(amount(), 0..10))| {
            // amounts are guaranteed to be in [0, MAX_AMOUNT]
            // and their sum won't overflow i128
        });
    }
}
```

## Migration Guide

### Before (Pre-Issue #1668)

Each contract had its own test setup:

```rust
// In contract/certificate/src/lib.rs or tests
#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    fn setup() -> (Env, Address) {
        let env = Env::default();
        env.mock_all_auths();
        let admin = Address::generate(&env);
        (env, admin)
    }

    #[test]
    fn test_something() {
        let (env, admin) = setup();
        // test logic
    }
}
```

### After (With Shared Helpers)

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use brain_storm_shared::test_helpers::{TestContext, contract_setup};

    #[test]
    fn test_something() {
        let ctx = TestContext::new();
        // or
        let (env, admin) = contract_setup::basic_setup();
        // test logic
    }
}
```

## Extending the Helpers

To add new common test patterns:

1. Add the helper to `contracts/shared/src/test_helpers.rs`
2. Document usage in this guide
3. Update the module's doc comment
4. Add a test for the helper in the test module

## Coverage Requirements

All test helpers are compiled only for tests and when the `testutils` feature is enabled.
They do **not** ship in production wasm. Helpers themselves are not required to be covered by tests,
but code that *uses* them must maintain 85%+ coverage as per issue requirements.

## References

- **Issue #102**: Original shared test setup pattern
- **Issue #1668**: Standardize contract test utilities (this issue)
- `contracts/shared/src/test_helpers.rs`: Full implementation
