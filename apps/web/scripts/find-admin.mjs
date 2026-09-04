import sql from "../src/app/api/utils/sql.js";
const users = await sql`SELECT u.id, u.email, u.first_name, u.last_name, r.name as role FROM dental_users u JOIN dental_roles r ON u.role_id = r.id ORDER BY u.id LIMIT 10`;
console.log(JSON.stringify(users, null, 2));
