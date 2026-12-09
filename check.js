const fs = require('fs');
const content = fs.readFileSync('src/components/AppleDashboard.tsx', 'utf8');
const lines = content.split('\n');

let openTags = [];
// Match opening <tag> or closing </tag>
const tagRegex = /<(\/?[a-zA-Z0-9:-]+)([^>]*?)>/g;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  let match;
  while ((match = tagRegex.exec(line)) !== null) {
    const fullTag = match[0];
    const tagName = match[1];
    
    // Ignore self-closing tags and standard self-closed elements
    if (fullTag.endsWith('/>') || ['img', 'circle', 'path', 'svg', 'rect', 'line', 'input', 'br', 'hr', 'meta', 'link'].includes(tagName.toLowerCase())) {
      continue;
    }
    
    if (tagName.startsWith('/')) {
      const closingName = tagName.slice(1);
      if (openTags.length > 0 && openTags[openTags.length - 1].name === closingName) {
        openTags.pop();
      } else {
        console.log(`Mismatched closing tag at line ${i+1}: ${fullTag}. Expected: </${openTags[openTags.length - 1]?.name || 'none'}>`);
      }
    } else {
      openTags.push({ name: tagName, line: i + 1, text: fullTag });
    }
  }
}
console.log('Trailing open tags:', openTags.slice(-10));
