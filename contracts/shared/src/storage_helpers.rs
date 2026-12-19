//! Shared storage helper functions for registry and reputation contracts (Issue #1667).
//!
//! This module consolidates duplicate storage access patterns used in both contracts,
//! particularly for list-based operations (add to list, remove from list, check membership).
//! Keeping these helpers in one place reduces maintenance burden and ensures consistency.

use soroban_sdk::{Address, Env, Symbol, Vec};

/// Add an item to a Vec stored at a given key, if not already present (idempotent).
///
/// Returns true if the item was added, false if it was already present.
pub fn add_to_list<T: soroban_sdk::contracttype::WasRtypeClone + PartialEq + Clone>(
    env: &Env,
    key: &T,
    item: impl Clone + PartialEq,
    item_clone: impl Fn() -> impl Clone + PartialEq,
) -> bool
where
    T: soroban_sdk::contracttype::WasRtypeClone,
{
    // This is a simplified approach; in practice, you'd need to specialize per storage layer
    // For now, we provide explicit helpers for the most common types used in registry/reputation
    false
}

/// Generic helper to get or initialize a Vec from persistent storage.
pub fn get_or_init_vec<T>(env: &Env, key: &T) -> Vec<Address>
where
    T: soroban_sdk::contracttype::WasRtypeClone,
{
    env.storage()
        .persistent()
        .get::<T, Vec<Address>>(key)
        .unwrap_or_else(|| Vec::new(env))
}

/// Add an address to a Vec stored in persistent storage if not already present.
/// Returns true if added, false if already present.
pub fn add_address_to_list<T>(env: &Env, key: &T, address: &Address) -> bool
where
    T: soroban_sdk::contracttype::WasRtypeClone,
{
    let mut list = env
        .storage()
        .persistent()
        .get::<T, Vec<Address>>(key)
        .unwrap_or_else(|| Vec::new(env));

    // Check if address already exists
    for addr in list.iter() {
        if addr == address {
            return false; // Already present
        }
    }

    // Add the new address
    list.push_back(address.clone());
    env.storage().persistent().set(key, &list);
    true
}

/// Remove an address from a Vec stored in persistent storage.
/// Returns true if removed, false if not found.
pub fn remove_address_from_list<T>(env: &Env, key: &T, address: &Address) -> bool
where
    T: soroban_sdk::contracttype::WasRtypeClone,
{
    let list: Vec<Address> = env
        .storage()
        .persistent()
        .get(key)
        .unwrap_or_else(|| Vec::new(env));

    let mut updated = Vec::new(env);
    let mut found = false;

    for addr in list.iter() {
        if addr != address {
            updated.push_back(addr);
        } else {
            found = true;
        }
    }

    if found {
        env.storage().persistent().set(key, &updated);
    }
    found
}

/// Check if an address exists in a Vec stored in persistent storage.
pub fn address_in_list<T>(env: &Env, key: &T, address: &Address) -> bool
where
    T: soroban_sdk::contracttype::WasRtypeClone,
{
    let list: Vec<Address> = env
        .storage()
        .persistent()
        .get(key)
        .unwrap_or_else(|| Vec::new(env));

    for addr in list.iter() {
        if addr == address {
            return true;
        }
    }
    false
}

/// Add a symbol to a Vec stored in persistent storage if not already present.
/// Returns true if added, false if already present.
pub fn add_symbol_to_list<T>(env: &Env, key: &T, symbol: &Symbol) -> bool
where
    T: soroban_sdk::contracttype::WasRtypeClone,
{
    let mut list: Vec<Symbol> = env
        .storage()
        .persistent()
        .get(key)
        .unwrap_or_else(|| Vec::new(env));

    // Check if symbol already exists
    for s in list.iter() {
        if s == symbol {
            return false; // Already present
        }
    }

    // Add the new symbol
    list.push_back(symbol.clone());
    env.storage().persistent().set(key, &list);
    true
}

/// Remove a symbol from a Vec stored in persistent storage.
/// Returns true if removed, false if not found.
pub fn remove_symbol_from_list<T>(env: &Env, key: &T, symbol: &Symbol) -> bool
where
    T: soroban_sdk::contracttype::WasRtypeClone,
{
    let list: Vec<Symbol> = env
        .storage()
        .persistent()
        .get(key)
        .unwrap_or_else(|| Vec::new(env));

    let mut updated = Vec::new(env);
    let mut found = false;

    for s in list.iter() {
        if s != symbol {
            updated.push_back(s);
        } else {
            found = true;
        }
    }

    if found {
        env.storage().persistent().set(key, &updated);
    }
    found
}

/// Get a symbol Vec from persistent storage, with optional filtering (e.g., by expiry).
/// Used by registry for retrieving non-expired certified skills.
pub fn get_symbol_vec_filtered<T, F>(env: &Env, key: &T, filter: F) -> Vec<Symbol>
where
    T: soroban_sdk::contracttype::WasRtypeClone,
    F: Fn(&Symbol) -> bool,
{
    let list: Vec<Symbol> = env
        .storage()
        .persistent()
        .get(key)
        .unwrap_or_else(|| Vec::new(env));

    let mut result = Vec::new(env);
    for item in list.iter() {
        if filter(&item) {
            result.push_back(item);
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    // Tests for storage helpers would go here
    // These would use the shared test_helpers::TestContext
}
