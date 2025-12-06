---
description: Security audit of dependencies
allowed-tools: Bash,Read,WebSearch
---

# Dependency Security Audit

Running a comprehensive security audit of all project dependencies.

## Audit Scope

### Frontend (npm)
- @stellar/stellar-sdk
- @stellar/freighter-api
- @creit.tech/stellar-wallets-kit
- next, react, react-dom
- @upstash/redis
- All other dependencies

### Contracts (Cargo)
- soroban-sdk
- All transitive dependencies

## Audit Commands

```bash
# Frontend - npm audit
cd frontend && npm audit

# Frontend - check outdated
cd frontend && npm outdated

# Contracts - cargo audit (if installed)
cd contracts && cargo audit 2>/dev/null || echo "cargo-audit not installed"

# Contracts - check outdated
cd contracts && cargo outdated 2>/dev/null || echo "cargo-outdated not installed"
```

## What I Check

1. **Known vulnerabilities** - CVEs in dependencies
2. **Outdated packages** - Major version updates available
3. **Deprecated packages** - No longer maintained
4. **License compliance** - MIT/Apache compatible
5. **Supply chain risks** - Suspicious recent changes

## Severity Levels

| Level | Action Required |
|-------|-----------------|
| Critical | Block deployment, fix immediately |
| High | Fix before next release |
| Moderate | Plan fix in next sprint |
| Low | Monitor, fix when convenient |

## Recommendations

After audit, I will provide:
- List of vulnerabilities found
- Recommended version updates
- Breaking changes to watch for
- Mitigation strategies if no fix available

Let me run the security audit now.
