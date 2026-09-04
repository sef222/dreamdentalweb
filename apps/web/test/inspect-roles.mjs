import sql from "../src/app/api/utils/sql.js";

const roles = await sql`
  SELECT r.id, r.name as role_name, COUNT(rp.permission_id) as perm_count
  FROM dental_roles r
  LEFT JOIN dental_role_permissions rp ON r.id = rp.role_id
  GROUP BY r.id, r.name
`;
console.log("ROLES:", roles);

const perms = await sql`
  SELECT r.name as role, p.key 
  FROM dental_role_permissions rp 
  JOIN dental_roles r ON rp.role_id = r.id 
  JOIN dental_permissions p ON rp.permission_id = p.id 
  ORDER BY r.name, p.key
`;
console.log("PERMS:", perms);

const users = await sql`
  SELECT u.id, u.email, u.first_name, r.name as role_name 
  FROM dental_users u
  JOIN dental_roles r ON u.role_id = r.id
`;
console.log("USERS:", users);
