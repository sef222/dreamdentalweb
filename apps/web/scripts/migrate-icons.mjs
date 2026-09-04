import fs from 'fs';
import path from 'path';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
import MagicString from 'magic-string';

const traverse = traverseModule.default;

const EMOJI_MAP = {
  "⊞": "LayoutDashboard",
  "👥": "Users",
  "📅": "Calendar",
  "📆": "Calendar",
  "📋": "ClipboardList",
  "🪥": "Stethoscope",
  "👨‍⚕️": "UserCog",
  "🦷✨": "CustomToothIcon",
  "🦷": "CustomToothIcon",
  "📸": "Camera",
  "🧪": "TestTube",
  "💰": "CircleDollarSign",
  "💵": "Wallet",
  "💳": "CreditCard",
  "📦": "Package",
  "📊": "BarChart3",
  "📈": "ChartColumn",
  "👨‍⚕️": "UserCog",
  "👨": "User",
  "⚕": "Activity", 
  "🕒": "Clock",
  "⏳": "Hourglass",
  "📝": "FileText",
  "📄": "File",
  "⚙": "Settings",
  "⚙️": "Settings",
  "🚪": "LogOut",
  "✏": "Pencil",
  "✏️": "Pencil",
  "🗑": "Trash2",
  "🗑️": "Trash2",
  "📤": "Upload",
  "📥": "Download",
  "🔄": "RefreshCw",
  "🏠": "House",
  "✅": "CheckCircle2",
  "✓": "Check",
  "❌": "XCircle",
  "✕": "X",
  "🔍": "Search",
  "👤": "CircleUser",
  "🔒": "Lock",
  "⚠": "AlertTriangle",
  "🔴": "Circle",
  "📞": "Phone",
  "👋": "Hand",
  "☕": "Coffee",
  "📭": "Mailbox",
  "🏥": "Building2",
  "✨": "Sparkles",
  "📁": "Folder",
  "⚡": "Zap",
  "📏": "Ruler",
  "📐": "Ruler",
  "🔑": "Key"
};

const regexEmojis = new RegExp(Object.keys(EMOJI_MAP).sort((a,b) => b.length - a.length).join('|'), 'g');

function getIconMapping(text) {
  let matched = null;
  for (const emoji of Object.keys(EMOJI_MAP).sort((a,b) => b.length - a.length)) {
    if (text.includes(emoji)) {
      return { emoji, icon: EMOJI_MAP[emoji] };
    }
  }
  return null;
}

function processFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  if (!regexEmojis.test(content)) return;

  let ast;
  try {
    ast = parse(content, {
      sourceType: 'module',
      plugins: ['jsx', 'typescript'],
    });
  } catch (e) {
    console.error(`Error parsing ${filePath}:`, e.message);
    return;
  }

  const ms = new MagicString(content);
  const importsToAdd = new Set();
  let hasChanges = false;
  let customToothNeeded = false;

  traverse(ast, {
    StringLiteral(path) {
      const { node, parent } = path;
      const text = node.value;
      const match = getIconMapping(text);
      
      if (match) {
        // Only replace if it's exactly the emoji, or if it's an object property `icon: "emoji"`
        if (parent.type === 'ObjectProperty' && parent.key.name === 'icon' && text === match.emoji) {
           // Wait, for Sidebar NAV_GROUPS we want the component reference, not instantiated component.
           // Because we do <item.icon /> later. So we should just output `match.icon`.
           ms.overwrite(node.start, node.end, match.icon);
           if (match.icon === 'CustomToothIcon') customToothNeeded = true;
           else importsToAdd.add(match.icon);
           hasChanges = true;
        } else if (parent.type === 'JSXAttribute' && parent.name.name === 'icon' && text === match.emoji) {
           ms.overwrite(node.start, node.end, `{<${match.icon} className="h-5 w-5" />}`);
           if (match.icon === 'CustomToothIcon') customToothNeeded = true;
           else importsToAdd.add(match.icon);
           hasChanges = true;
        } else if (text === match.emoji) {
           // It's a string literal that is EXACTLY the emoji. E.g. { isActive ? "🏠" : "🔑" }
           // We can replace it with `<House className="w-5 h-5" />`
           if (parent.type === 'JSXExpressionContainer') {
              ms.overwrite(node.start, node.end, `<${match.icon} className="h-5 w-5" />`);
              if (match.icon === 'CustomToothIcon') customToothNeeded = true;
              else importsToAdd.add(match.icon);
              hasChanges = true;
           }
        }
      }
    },
    JSXText(path) {
      const { node } = path;
      let text = node.value;
      const match = getIconMapping(text);
      if (match) {
         // It might have spaces around it. Replace the emoji itself.
         let newText = text.replace(match.emoji, `<${match.icon} className="h-5 w-5 inline-block" />`);
         // Wait, JSXText doesn't support `<` inside the text directly, it must be split or we replace the whole JSXText with a new expression.
         // Actually, if we overwrite the raw string in magic-string, Babel doesn't care since we serialize the magic-string at the end!
         // Wait, in JSX, `  📅  ` replaced with `  <Calendar className="..." />  ` is perfectly valid JSX syntax!
         // magic-string operates on the raw file content, so it will just inject JSX elements where the text was.
         // BUT if the text is inside an attribute, it's different. JSXText is only for children.
         
         const regex = new RegExp(Object.keys(EMOJI_MAP).sort((a,b) => b.length - a.length).map(e => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
         
         let replaced = false;
         let m;
         let offset = 0;
         const originalStr = content.substring(node.start, node.end);
         let newStr = originalStr;

         // Since replacing multiple emojis in one JSXText could get offset math complicated,
         // we just do a simple replace on the string and overwrite the whole node.
         let modifiedStr = originalStr.replace(regex, (emj) => {
            const ic = EMOJI_MAP[emj];
            if (ic) {
                replaced = true;
                if (ic === 'CustomToothIcon') customToothNeeded = true;
                else importsToAdd.add(ic);
                return `<${ic} className="h-5 w-5 inline-block" />`;
            }
            return emj;
         });

         if (replaced) {
           ms.overwrite(node.start, node.end, modifiedStr);
           hasChanges = true;
         }
      }
    },
    TemplateElement(path) {
      // E.g. `${p.emoji || '🦷'} ${p.name}` -> wait, '🦷' is a StringLiteral inside LogicalExpression! TemplateElement is the static part.
      const { node } = path;
      const text = node.value.raw;
      const regex = new RegExp(Object.keys(EMOJI_MAP).sort((a,b) => b.length - a.length).map(e => e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
      
      let replaced = false;
      let modifiedStr = text.replace(regex, (emj) => {
          const ic = EMOJI_MAP[emj];
          if (ic) {
              replaced = true;
              if (ic === 'CustomToothIcon') customToothNeeded = true;
              else importsToAdd.add(ic);
              // Inside template literal we cannot just inject JSX unless it's handled.
              // This is dangerous, so we just strip the emoji in template strings for now, or replace with icon name.
              return ''; 
          }
          return emj;
      });

      if (replaced) {
        ms.overwrite(node.start, node.end, modifiedStr);
        hasChanges = true;
      }
    }
  });

  if (hasChanges) {
    let finalCode = ms.toString();
    
    // Auto import
    if (importsToAdd.size > 0) {
      const importStmt = `import { ${Array.from(importsToAdd).join(', ')} } from "lucide-react";\n`;
      finalCode = importStmt + finalCode;
    }
    if (customToothNeeded) {
      // Find the relative path to CustomToothIcon
      const srcDir = path.resolve('./src');
      const currentDir = path.dirname(filePath);
      let relPath = path.relative(currentDir, path.join(srcDir, 'components', 'CustomToothIcon'));
      if (!relPath.startsWith('.')) relPath = './' + relPath;
      // convert backslashes to forward slashes
      relPath = relPath.replace(/\\\\/g, '/');
      const importStmt = `import { CustomToothIcon } from "${relPath}";\n`;
      finalCode = importStmt + finalCode;
    }

    fs.writeFileSync(filePath, finalCode, 'utf8');
    console.log(`Updated ${filePath}`);
  }
}

function walkDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      if (file !== 'node_modules' && file !== '.git' && file !== 'api') {
        walkDir(fullPath);
      }
    } else if (fullPath.endsWith('.js') || fullPath.endsWith('.jsx') || fullPath.endsWith('.ts') || fullPath.endsWith('.tsx')) {
      processFile(fullPath);
    }
  }
}

walkDir(path.resolve('./src'));
