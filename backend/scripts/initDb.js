const db = require('../config/database');
const User = require('../models/user');
const Guild = require('../models/guild');
const Game = require('../models/game');
const GameField = require('../models/gameField');
const Permission = require('../models/permission');
const Policy = require('../models/policy');
const Relationship = require('../models/relationship');
const { GAME_TEMPLATES } = require('../config/gameTemplate');
const { ROLES, PERMISSIONS, ROLE_PERMISSIONS, RELATIONSHIP_TYPES, POLICY_EFFECTS } = require('../config/constants');
require('dotenv').config();

const initializeDatabase = async () => {
  try {
    console.log('Initializing database...');

    // Initialize tables
    await db.initialize();
    console.log('Tables created successfully');
    
    // Seed permissions
    console.log('\nSeeding permissions...');
    await seedPermissions();

    // Seed role-permission mappings
    console.log('\nSeeding role-permission mappings...');
    await seedRolePermissions();

    // Seed ABAC policies
    console.log('\nSeeding ABAC policies...');
    await seedPolicies();

    const defaultGuildId = await seedDefaultGuild();

    // Check if default admin exists
    const admin = await User.findByUsername('admin');
    if (!admin) {
      // Create default leader account
      const adminId = await User.create('admin', 'admin@guild.com', 'password', ROLES.LEADER, { emailVerified: true });
      console.log('\nDefault leader account created');
      console.log('Username: admin');
      console.log('Password: password');
      console.log('Role: leader');
      console.log('Placeholder Password until actual deployment');

      // Create ReBAC relationship: admin leads the default guild
      await Relationship.create('user', adminId, RELATIONSHIP_TYPES.LEADS, 'guild', defaultGuildId);
      await Relationship.create('user', adminId, RELATIONSHIP_TYPES.MEMBER_OF, 'guild', defaultGuildId);
      console.log('Admin relationships created (leads guild, member_of guild)');
    } else {
      await User.markEmailVerified(admin.id);
      console.log('\nDefault admin account already exists');
    }

    // Seed predefined games
    console.log('\nSeeding game templates...');
    await seedGames();

    console.log('\n========================================');
    console.log('Database initialization finished, stuff');
    console.log('========================================');
    await db.close();
  } catch (error) {
    console.error('Error initializing database:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
};

// Reable Permisssions
const generatePermissionDescription = (resource, action) => {
  const resourceNames = {
    profile: 'profile',
    member: 'member',
    guild: 'guild',
    game: 'game',
    policy: 'access policy'
  };

  const actionDescriptions = {
    'create': 'Create',
    'read': 'View',
    'update': 'Update',
    'update:own': 'Update own',
    'update:any': 'Update any',
    'update:manage': 'Manage updates for',
    'update_role': 'Update roles of',
    'delete': 'Delete',
    'delete:own': 'Delete own',
    'delete:any': 'Delete any',
    'delete:manage': 'Manage deletion of',
    'join': 'Join',
    'leave': 'Leave',
    'manage': 'Manage'
  };

  const resourceName = resourceNames[resource] || resource;
  const actionDesc = actionDescriptions[action] || action.replace(/_/g, ' ').replace(/:/g, ' ');

  // Pluralize resource for certain actions
  const pluralActions = ['read', 'update:any', 'delete:any', 'update:manage', 'delete:manage', 'manage'];
  const resourceDisplay = pluralActions.includes(action) ? `${resourceName}s` : resourceName;

  return `${actionDesc} ${resourceDisplay}`;
};

// Dynamically generates from PERMISSIONS constant to ensure sync
// Seed all permission records into the permissions table
const seedPermissions = async () => {
  // Build permission definitions dynamically from PERMISSIONS constant
  const permissionDefs = Object.values(PERMISSIONS).map(permName => {
    // Parse permission name (e.g., "profile:update:own" -> resource: "profile", action: "update:own")
    const parts = permName.split(':');
    const resource = parts[0];
    const action = parts.slice(1).join(':');
    
    // Generate readable description
    const description = generatePermissionDescription(resource, action);
    
    return {
      name: permName,
      description,
      resource,
      action
    };
  });

  for (const perm of permissionDefs) {
    const existing = await Permission.findByName(perm.name);
    if (!existing) {
      await Permission.create(perm.name, perm.description, perm.resource, perm.action);
      console.log(`  Created permission: ${perm.name}`);
    } else {
      console.log(`  Permission "${perm.name}" already exists, skipping...`);
    }
  }
};

// Seed role-permission mappings.
const seedRolePermissions = async () => {
  for (const [role, permissionNames] of Object.entries(ROLE_PERMISSIONS)) {
    for (const permName of permissionNames) {
      const permission = await Permission.findByName(permName);
      if (!permission) {
        console.warn(`  Warning: Permission "${permName}" not found, skipping...`);
        continue;
      }

      // Check if mapping already exists
      const hasPermission = await Permission.roleHasPermission(role, permName);
      if (!hasPermission) {
        await Permission.assignToRole(role, permission.id);
        console.log(`  Assigned ${permName} to role: ${role}`);
      } else {
        console.log(`  Role "${role}" already has "${permName}", skipping...`);
      }
    }
  }
};

// Default ABAC Policies
const seedPolicies = async () => {
  const defaultPolicies = [
    {
      name: 'own_resource_edit',
      description: 'Allow users to update their own resources',
      resource: 'profile',
      action: 'update',
      conditions: {
        'subject.id': { '$eq': 'resource.user_id' }
      },
      effect: POLICY_EFFECTS.ALLOW,
      priority: 10
    },
    {
      name: 'deny_self_demotion',
      description: 'Prevent users from changing their own role',
      resource: 'member',
      action: 'update_role',
      conditions: {
        'subject.id': { '$eq': 'resource.id' }
      },
      effect: POLICY_EFFECTS.DENY,
      priority: 100 // High priority — deny overrides
    },
    {
      name: 'deny_join_while_in_guild',
      description: 'Prevent users from joining another guild while already in one',
      resource: 'guild',
      action: 'join',
      conditions: {
        'subject.current_guild_id': { '$neq': null }
      },
      effect: POLICY_EFFECTS.DENY,
      priority: 100
    },
    {
      name: 'deny_leave_without_membership',
      description: 'Prevent users from leaving a guild they do not belong to',
      resource: 'guild',
      action: 'leave',
      conditions: {
        'resource.requester_is_member': { '$eq': false }
      },
      effect: POLICY_EFFECTS.DENY,
      priority: 100
    },
    {
      name: 'deny_leader_leave_without_successor',
      description: 'Prevent a sole guild leader from leaving without another leader in place',
      resource: 'guild',
      action: 'leave',
      conditions: {
        'resource.requester_is_sole_leader': { '$eq': true }
      },
      effect: POLICY_EFFECTS.DENY,
      priority: 110
    }
  ];

  for (const policyDef of defaultPolicies) {
    const existing = await Policy.findByName(policyDef.name);
    if (!existing) {
      await Policy.create(policyDef);
      console.log(`  Created policy: ${policyDef.name} (${policyDef.effect})`);
    } else {
      console.log(`  Policy "${policyDef.name}" already exists, skipping...`);
    }
  }
};

const seedDefaultGuild = async () => {
  const existingGuild = await Guild.findBySlug('default');
  if (existingGuild) {
    console.log('\nDefault guild already exists');
    return existingGuild.id;
  }

  const guildId = await Guild.create({
    name: 'Default Guild',
    slug: 'default',
    description: 'The default guild for newly registered members.',
    created_by: null
  });

  console.log('\nDefault guild created');
  return guildId;
};

// Seed predefined game templates.
const seedGames = async () => {
  for (const template of GAME_TEMPLATES) {
    // Check if game already exists
    const existingGame = await Game.findBySlug(template.slug);

    if (existingGame) {
      console.log(`  Game "${template.name}" already exists, skipping...`);
      continue;
    }

    // Create the game
    const gameId = await Game.create({
      name: template.name,
      slug: template.slug,
      icon: template.icon,
      is_custom: false,
      created_by: null
    });

    console.log(`  Created game: ${template.name}`);

    // Create fields for the game
    if (template.fields && template.fields.length > 0) {
      await GameField.bulkCreate(gameId, template.fields);
      console.log(`    Added ${template.fields.length} fields`);
    }
  }
};

initializeDatabase();