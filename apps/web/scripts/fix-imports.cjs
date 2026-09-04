const fs = require('fs');
const path = require('path');

function walk(dir) {
  fs.readdirSync(dir).forEach(file => {
    let p = path.join(dir, file);
    if (fs.statSync(p).isDirectory()) {
      walk(p);
    } else if (p.endsWith('.js') || p.endsWith('.jsx')) {
      let c = fs.readFileSync(p, 'utf8');
      let changed = false;
      let nc = c.replace(/import \{ CustomToothIcon \} from "([^"]+)"/g, (match, p1) => {
        let fixed = p1.replace(/\\/g, '/');
        if (fixed !== p1) changed = true;
        return `import { CustomToothIcon } from "${fixed}"`;
      });
      if (changed) {
        fs.writeFileSync(p, nc);
        console.log('fixed', p);
      }
    }
  });
}

walk('src');
