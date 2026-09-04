const fs = require('fs');
const path = require('path');

function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach(f => {
    let dirPath = path.join(dir, f);
    let isDirectory = fs.statSync(dirPath).isDirectory();
    isDirectory ? walkDir(dirPath, callback) : callback(path.join(dir, f));
  });
}

const targetDir = path.join(__dirname, 'src');

walkDir(targetDir, (filePath) => {
  if (!filePath.endsWith('.js') && !filePath.endsWith('.jsx')) return;
  
  let content = fs.readFileSync(filePath, 'utf8');
  let newContent = content.replace(/localStorage\.getItem\("dental_token"\)/g, 'sessionStorage.getItem("dental_token")');
  newContent = newContent.replace(/localStorage\.getItem\("dental_user"\)/g, 'sessionStorage.getItem("dental_user")');
  newContent = newContent.replace(/localStorage\.setItem\("dental_token"/g, 'sessionStorage.setItem("dental_token"');
  newContent = newContent.replace(/localStorage\.setItem\("dental_user"/g, 'sessionStorage.setItem("dental_user"');
  newContent = newContent.replace(/localStorage\.removeItem\("dental_token"\)/g, 'sessionStorage.removeItem("dental_token")');
  newContent = newContent.replace(/localStorage\.removeItem\("dental_user"\)/g, 'sessionStorage.removeItem("dental_user")');

  if (content !== newContent) {
    fs.writeFileSync(filePath, newContent, 'utf8');
    console.log('Updated', filePath);
  }
});
