#!/bin/bash
# Pre-commit validation hook
# Runs checks before git commit commands

TOOL_INPUT="$1"

# Only run for git commit commands
if ! echo "$TOOL_INPUT" | grep -qE "git commit"; then
    exit 0
fi

echo "=== Pre-commit Validation ==="

# Check if we're in the right directory
if [ ! -f "/Users/munay/dev/astro-wall/CLAUDE.md" ]; then
    echo "WARNING: Not in astro-wall directory"
    exit 0
fi

# Quick type check reminder
echo "Reminder: Ensure TypeScript types are synchronized with contracts"

# Check for common issues in staged files
STAGED_FILES=$(cd /Users/munay/dev/astro-wall && git diff --cached --name-only 2>/dev/null)

if echo "$STAGED_FILES" | grep -q "contracts/"; then
    echo "Contract files staged - verify frontend types are updated"
fi

if echo "$STAGED_FILES" | grep -q "\.env"; then
    echo "WARNING: .env file in staged changes - verify no secrets exposed"
fi

exit 0
