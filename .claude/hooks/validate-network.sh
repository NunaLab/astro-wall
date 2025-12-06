#!/bin/bash
# Validate network safety - prevent accidental mainnet operations
# This hook warns when mainnet-related commands are detected

TOOL_INPUT="$1"

# Check if command contains mainnet-related operations
if echo "$TOOL_INPUT" | grep -qiE "(mainnet|--network\s+main|MAINNET|production|--prod)"; then
    echo "WARNING: Mainnet operation detected!"
    echo "Command: $TOOL_INPUT"
    echo "Please confirm this is intentional."
    # Don't block, just warn (exit 0)
    # To block: exit 2
fi

# Check for dangerous git operations
if echo "$TOOL_INPUT" | grep -qiE "(git push.*--force|git reset --hard|git clean -fd)"; then
    echo "WARNING: Destructive git operation detected!"
    echo "Command: $TOOL_INPUT"
fi

# Check for secret exposure
if echo "$TOOL_INPUT" | grep -qiE "(cat.*\.env|echo.*SECRET|echo.*KEY|print.*credential)"; then
    echo "WARNING: Potential secret exposure detected!"
    echo "Command: $TOOL_INPUT"
fi

exit 0
