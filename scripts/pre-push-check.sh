#!/usr/bin/env bash
# FitCoach pre-push validation
# Install: cp scripts/pre-push-check.sh .git/hooks/pre-push && chmod +x .git/hooks/pre-push
#
# Runs automatically before every `git push`. Blocks the push if any check fails.

set -e
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

echo -e "${YELLOW}🔍 FitCoach pre-push checks...${NC}"

# 1. Extract inline script from index.html
node - <<'EOF'
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const start = html.indexOf('<script>');
const end   = html.lastIndexOf('</script>');
if (start === -1 || end === -1) { console.error('Could not find <script> block'); process.exit(1); }
fs.writeFileSync('/tmp/fitcoach_inline.js', html.slice(start + 8, end));
EOF

# 2. Syntax check
if node --check /tmp/fitcoach_inline.js 2>&1; then
  echo -e "${GREEN}✅ JS syntax OK${NC}"
else
  echo -e "${RED}❌ JS syntax error in index.html — fix before pushing${NC}"
  exit 1
fi

# 3. Curly quote check
node - <<'EOF'
const fs = require('fs');
const js = fs.readFileSync('/tmp/fitcoach_inline.js', 'utf8');
const curly = ['‘','’','“','”'];
const found = [];
js.split('\n').forEach((line, i) => {
  curly.forEach(ch => { if (line.includes(ch)) found.push(`  line ${i+1}: ${line.trim().slice(0,80)}`); });
});
if (found.length) {
  console.error('❌ Curly/smart quotes in inline JS (will break parsing):');
  found.forEach(l => console.error(l));
  process.exit(1);
}
console.log('✅ No curly quotes');
EOF

# 4. Required DOM IDs
node - <<'EOF'
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const required = [
  'auth-screen','profile-menu-button','profile-menu-panel',
  'social-chat','friend-list','friend-requests','social-workouts','social-chat-title',
  'coach-sidebar','trainee-sidebar','coach-views','trainee-views',
  'network-graph','coach-invites',
];
const missing = required.filter(id => !html.includes(`id="${id}"`));
if (missing.length) {
  console.error('❌ Missing required DOM IDs: ' + missing.map(id => '#'+id).join(', '));
  process.exit(1);
}
console.log(`✅ All ${required.length} required DOM IDs present`);
EOF

# 5. fitCoachApp defined
if grep -q 'window\.fitCoachApp = {' index.html; then
  echo -e "${GREEN}✅ window.fitCoachApp defined${NC}"
else
  echo -e "${RED}❌ window.fitCoachApp missing from index.html${NC}"
  exit 1
fi

echo -e "${GREEN}🎉 All checks passed — pushing...${NC}"
