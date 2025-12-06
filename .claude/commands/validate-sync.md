---
description: Validate TS types match Rust structs
allowed-tools: Bash,Read,Grep
---

# Validate Contract/TypeScript Synchronization

Validating that TypeScript types in `frontend/src/core/contracts/types.ts` match the Rust struct definitions in contracts.

## Validation Steps

1. Read Rust contract struct definitions
2. Read TypeScript interface definitions
3. Compare field names and types
4. Report any mismatches

## Type Mapping Reference

| Rust Type | TypeScript Type |
|-----------|-----------------|
| `Address` | `string` |
| `String` | `string` |
| `u32` | `number` |
| `u64` | `bigint` |
| `i128` | `bigint` |
| `bool` | `boolean` |
| `Option<T>` | `T \| null` |
| `Vec<T>` | `T[]` |
| `Map<K,V>` | `Map<K,V>` |

## Files to Check

- `contracts/pixel-grid-core/src/lib.rs` → Core structs
- `contracts/pixel-grid-rental/src/lib.rs` → Rental structs
- `frontend/src/core/contracts/types.ts` → TypeScript types

Let me validate the synchronization now.
