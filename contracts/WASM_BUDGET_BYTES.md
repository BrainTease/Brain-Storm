# WASM Size Budgets and Enforcement — Issue #1672

## Overview

This document defines the **enforced WASM size budgets** for all contracts in
the Brain-Storm workspace. Each contract is compiled with the release profile
(`opt-level = "z"`, LTO, etc.) and must not exceed its documented budget.

The purpose is to:

1. Prevent binary bloat that increases gas costs and deployment overhead
2. Detect size regressions early in CI before merge
3. Guide optimization efforts toward measurable targets
4. Enable blockchain deployment with reasonable resource footprint

## Budget Table

| Contract             | Budget | Current | Status        | Last Updated |
| -------------------- | ------ | ------- | ------------- | ------------ |
| shared               | 32 KB  | —       | ⚠️ To measure | #1672        |
| token                | 48 KB  | —       | ⚠️ To measure | #1672        |
| escrow               | 56 KB  | —       | ⚠️ To measure | #1672        |
| analytics            | 64 KB  | —       | ⚠️ To measure | #1672        |
| governance           | 72 KB  | —       | ⚠️ To measure | #1672        |
| liquidity_pool       | 80 KB  | —       | ⚠️ To measure | #1672        |
| royalty_distribution | 60 KB  | —       | ⚠️ To measure | #1672        |
| buyback              | 72 KB  | —       | ⚠️ To measure | #1672        |
| badges               | 68 KB  | —       | ⚠️ To measure | #1672        |
| certificate          | 56 KB  | —       | ⚠️ To measure | #1672        |
| credential_metadata  | 64 KB  | —       | ⚠️ To measure | #1672        |
| reputation           | 60 KB  | —       | ⚠️ To measure | #1672        |
| scholarship_fund     | 64 KB  | —       | ⚠️ To measure | #1672        |
| grants               | 68 KB  | —       | ⚠️ To measure | #1672        |
| registry             | 56 KB  | —       | ⚠️ To measure | #1672        |
| market               | 72 KB  | —       | ⚠️ To measure | #1672        |
| dispute              | 68 KB  | —       | ⚠️ To measure | #1672        |
| nft                  | 64 KB  | —       | ⚠️ To measure | #1672        |
| token_restrictions   | 60 KB  | —       | ⚠️ To measure | #1672        |

## Compilation Instructions

### Build Release WASM

```sh
# Build all contracts with release profile optimization
cargo build --release --target wasm32-unknown-unknown

# Or build a single contract
cargo build --release --target wasm32-unknown-unknown -p brain-storm-token
```

### Measure Current Sizes

```sh
# Show all WASM sizes
ls -lh target/wasm32-unknown-unknown/release/*.wasm | awk '{print $9, $5}'

# Or use a one-liner for byte sizes
for f in target/wasm32-unknown-unknown/release/*.wasm; do
  size=$(stat -f%z "$f" 2>/dev/null || stat -c%s "$f" 2>/dev/null)
  name=$(basename "$f")
  echo "$name: $((size / 1024)) KB"
done
```

### Profile with twiggy

Identify large sections of a WASM artifact:

```sh
# Install twiggy (one-time setup)
cargo install twiggy

# Analyze top 20 largest items
twiggy top -n 20 target/wasm32-unknown-unknown/release/brain_storm_token.wasm

# Analyze call tree
twiggy top -n 20 --call-tree target/wasm32-unknown-unknown/release/brain_storm_token.wasm
```

### Further Optimize with wasm-opt

```sh
# Install wasm-opt (one-time setup)
npm install -g wasm-opt

# Apply aggressive size optimization
wasm-opt -Oz -o optimized.wasm target/wasm32-unknown-unknown/release/brain_storm_token.wasm

# Compare sizes
ls -lh brain_storm_token.wasm optimized.wasm
```

## CI Enforcement

The budget is enforced via GitHub Actions workflow. On every push/PR:

1. **Build Phase**: Compile all contracts with `cargo build --release --target wasm32-unknown-unknown`
2. **Measure Phase**: Extract WASM artifact sizes
3. **Assert Phase**: Compare against budgets in this file
4. **Fail** if any artifact exceeds budget (unless budget is updated with justification)

## Optimization Guidelines

### Strategy: Share Code

- Extract common patterns into `contracts/shared`
- Use `brain-storm-shared` helpers instead of duplicating logic
- Example: pausable, TTL extension, RBAC access control

### Strategy: Minimize String Literals

- Use `symbol_short!("key")` instead of `Symbol::new(&env, "key")`
- Each string literal adds ~20–50 bytes per occurrence
- Consolidate repeated strings into constants

### Strategy: Reduce Feature Flags

- Compile only necessary SDK features
- Example: `soroban-sdk = { version = "21.7", features = ["alloc"] }`
- Avoid enabling features you don't use

### Strategy: Inline Hot Functions

- Small, frequently-called functions should be `#[inline]`
- Reduces call overhead in WASM
- Use judiciously; profile to verify benefit

### Strategy: Use Smaller Types

- Use `u32` instead of `u64` where feasible (saves 4 bytes per field)
- Use `u8` for counts under 256
- Example: balance decimals (u32) instead of u64

### Strategy: Aggressive Link-Time Optimization

- The workspace already has `lto = true` and `codegen-units = 1`
- Minimal additional benefit from post-link optimization
- Focus on code-level optimizations first

## Updating Budgets

**When to increase a budget:**

- New required features
- Unavoidable increase in core logic
- Security fix that adds complexity

**Update procedure:**

1. Measure current WASM size after all optimizations
2. Document the reason in the PR (feature, security fix, etc.)
3. Update this table with new budget and date
4. Reference the GitHub issue/PR in the comment
5. Justify headroom (typically 5–10% above measured size)

**Example:**

```markdown
| token | 48 KB → 52 KB | Added signature verification for atomic swaps (#1234) | #1672 |
```

## Monitoring and Alerts

- Monitor WASM sizes on each build
- Alert on 5% increase from previous build
- Trend analysis: flag if average contract grows >10% over quarter
- Correlate with feature additions to validate necessity

## Rationale

Large WASM artifacts:

- Increase deployment cost and TTL extension overhead
- Waste blockchain storage resources
- Signal potential code bloat or feature creep
- Indicate insufficient code reuse

Enforced budgets encourage:

- Disciplined API design (simple, reusable)
- Shared utility libraries (less duplication)
- Aggressive testing and profiling
- Meaningful code review (size changes must be justified)

## References

- **Soroban documentation**: [WASM Limitations](https://soroban.stellar.org/)
- **twiggy**: [WASM code size profiler](https://docs.rs/twiggy/)
- **wasm-opt**: [WASM optimizer](https://github.com/WebAssembly/binaryen)
- **Issue #1672**: [GitHub issue](https://github.com/BrainTease/Brain-Storm/issues/1672)
