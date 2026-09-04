async function test() {
  try {
    const r = await fetch('http://localhost:4000/dashboard');
    const text = await r.text();
    // Look for error messages in script tags
    const errMatch = text.match(/\"name\":\"([^"]+)\".{0,200}\"message\":\"([^"]+)\"/s);
    const errMatch2 = text.match(/window\.onload[^}]+error = ({[^}]+})/s);
    if (errMatch2) {
      console.log("Error in page:", errMatch2[1]);
    } else if (errMatch) {
      console.log("Error:", errMatch[1], errMatch[2]);
    } else {
      // look for "sandbox:error" 
      const sandErr = text.match(/sandbox:error:detected.*?error: ({.+?})/s);
      if (sandErr) console.log("Sandbox error:", sandErr[1]);
      else console.log("No obvious error found, status:", r.status);
    }
  } catch(e) {
    console.error("Connection error:", e.message);
  }
}
test();
