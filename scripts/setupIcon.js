const fs = require('fs');
const path = require('path');

// Look for icon in multiple locations
const possibleSources = [
  path.join(__dirname, '..', 'public', 'icon-source.png'),
  path.join(__dirname, '..', 'assets', 'icon.png'),
  // Add your source image path here if needed
];

const destPng = path.join(__dirname, '..', 'public', 'icon.png');
const destIco = path.join(__dirname, '..', 'public', 'icon.ico');

// Check if icon.png already exists in public
if (fs.existsSync(destPng)) {
  console.log('✓ public/icon.png already exists');
  console.log('  Size:', fs.statSync(destPng).size, 'bytes');
} else {
  console.log('❌ public/icon.png not found');
  console.log('Please copy your logo image to public/icon.png');
  process.exit(1);
}

// Check if icon.ico exists
if (fs.existsSync(destIco)) {
  console.log('✓ public/icon.ico already exists');
  console.log('  Size:', fs.statSync(destIco).size, 'bytes');
} else {
  // Copy png as ico fallback
  fs.copyFileSync(destPng, destIco);
  console.log('✓ icon.ico created from icon.png');
}

console.log('');
console.log('✓ Icon setup complete!');
console.log('  Run: npm run build:desktop');
