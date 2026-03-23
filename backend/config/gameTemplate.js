const GAME_TEMPLATES = [
  {
    name: 'World of Warcraft',
    slug: 'wow',
    icon: 'wow.png',
    fields: [
      {
        field_name: 'Character Name',
        field_key: 'character_name',
        field_type: 'text',
        is_required: true,
        display_order: 1
      },
      {
        field_name: 'Class',
        field_key: 'class',
        field_type: 'select',
        is_required: true,
        display_order: 2,
        options: [
          'Death Knight', 'Demon Hunter', 'Druid', 'Evoker', 'Hunter',
          'Mage', 'Monk', 'Paladin', 'Priest', 'Rogue', 'Shaman',
          'Warlock', 'Warrior'
        ]
      },
      {
        field_name: 'Race',
        field_key: 'race',
        field_type: 'select',
        is_required: true,
        display_order: 3,
        options: [
          'Human', 'Dwarf', 'Night Elf', 'Gnome', 'Draenei', 'Worgen',
          'Pandaren (Alliance)', 'Void Elf', 'Lightforged Draenei',
          'Dark Iron Dwarf', 'Kul Tiran', 'Mechagnome',
          'Orc', 'Undead', 'Tauren', 'Troll', 'Blood Elf', 'Goblin',
          'Pandaren (Horde)', 'Nightborne', 'Highmountain Tauren',
          "Mag'har Orc", 'Zandalari Troll', 'Vulpera',
          'Dracthyr', 'Earthen'
        ]
      },
      {
        field_name: 'Specialization',
        field_key: 'spec',
        field_type: 'text',
        is_required: false,
        display_order: 4
      },
      {
        field_name: 'Level',
        field_key: 'level',
        field_type: 'number',
        is_required: false,
        display_order: 5
      },
      {
        field_name: 'Realm',
        field_key: 'realm',
        field_type: 'text',
        is_required: true,
        display_order: 6
      },
      {
        field_name: 'Item Level',
        field_key: 'item_level',
        field_type: 'number',
        is_required: false,
        display_order: 7
      },
      {
        field_name: 'Role',
        field_key: 'role',
        field_type: 'select',
        is_required: false,
        display_order: 8,
        options: ['Tank', 'Healer', 'DPS']
      }
    ]
  },
  {
    name: 'Final Fantasy XIV',
    slug: 'ffxiv',
    icon: 'ffxiv.png',
    fields: [
      {
        field_name: 'Character Name',
        field_key: 'character_name',
        field_type: 'text',
        is_required: true,
        display_order: 1
      },
      {
        field_name: 'Main Job',
        field_key: 'main_job',
        field_type: 'select',
        is_required: true,
        display_order: 2,
        options: [
          // Tanks
          'Paladin', 'Warrior', 'Dark Knight', 'Gunbreaker',
          // Healers
          'White Mage', 'Scholar', 'Astrologian', 'Sage',
          // Melee DPS
          'Monk', 'Dragoon', 'Ninja', 'Samurai', 'Reaper', 'Viper',
          // Physical Ranged DPS
          'Bard', 'Machinist', 'Dancer',
          // Magical Ranged DPS
          'Black Mage', 'Summoner', 'Red Mage', 'Pictomancer', 'Blue Mage'
        ]
      },
      {
        field_name: 'Data Center',
        field_key: 'data_center',
        field_type: 'select',
        is_required: true,
        display_order: 3,
        options: [
          'Aether', 'Primal', 'Crystal', 'Dynamis',
          'Chaos', 'Light', 'Shadow',
          'Elemental', 'Gaia', 'Mana', 'Meteor',
          'Materia'
        ]
      },
      {
        field_name: 'World/Server',
        field_key: 'world',
        field_type: 'text',
        is_required: true,
        display_order: 4
      },
      {
        field_name: 'Free Company',
        field_key: 'free_company',
        field_type: 'text',
        is_required: false,
        display_order: 5
      },
      {
        field_name: 'Role',
        field_key: 'role',
        field_type: 'select',
        is_required: false,
        display_order: 6,
        options: ['Tank', 'Healer', 'DPS']
      }
    ]
  },
  {
    name: 'Guild Wars 2',
    slug: 'gw2',
    icon: 'gw2.png',
    fields: [
      {
        field_name: 'Account Name',
        field_key: 'account_name',
        field_type: 'text',
        is_required: true,
        display_order: 1
      },
      {
        field_name: 'Main Character',
        field_key: 'main_character',
        field_type: 'text',
        is_required: true,
        display_order: 2
      },
      {
        field_name: 'Profession',
        field_key: 'profession',
        field_type: 'select',
        is_required: true,
        display_order: 3,
        options: [
          'Guardian', 'Warrior', 'Revenant',
          'Engineer', 'Ranger', 'Thief',
          'Elementalist', 'Mesmer', 'Necromancer'
        ]
      },
      {
        field_name: 'Elite Specialization',
        field_key: 'elite_spec',
        field_type: 'text',
        is_required: false,
        display_order: 4
      },
      {
        field_name: 'Server/World',
        field_key: 'server',
        field_type: 'text',
        is_required: false,
        display_order: 5
      },
      {
        field_name: 'Preferred Game Mode',
        field_key: 'game_mode',
        field_type: 'select',
        is_required: false,
        display_order: 6,
        options: ['PvE', 'PvP', 'WvW', 'Raids', 'Fractals']
      }
    ]
  },
  {
    name: 'Elder Scrolls Online',
    slug: 'eso',
    icon: 'eso.png',
    fields: [
      {
        field_name: 'Character Name',
        field_key: 'character_name',
        field_type: 'text',
        is_required: true,
        display_order: 1
      },
      {
        field_name: 'UserID (@name)',
        field_key: 'user_id',
        field_type: 'text',
        is_required: true,
        display_order: 2
      },
      {
        field_name: 'Alliance',
        field_key: 'alliance',
        field_type: 'select',
        is_required: true,
        display_order: 3,
        options: ['Aldmeri Dominion', 'Daggerfall Covenant', 'Ebonheart Pact']
      },
      {
        field_name: 'Class',
        field_key: 'class',
        field_type: 'select',
        is_required: true,
        display_order: 4,
        options: [
          'Dragonknight', 'Sorcerer', 'Nightblade', 'Templar',
          'Warden', 'Necromancer', 'Arcanist'
        ]
      },
      {
        field_name: 'Role',
        field_key: 'role',
        field_type: 'select',
        is_required: false,
        display_order: 5,
        options: ['Tank', 'Healer', 'Stamina DPS', 'Magicka DPS']
      },
      {
        field_name: 'Platform',
        field_key: 'platform',
        field_type: 'select',
        is_required: true,
        display_order: 6,
        options: ['PC/Mac NA', 'PC/Mac EU', 'PlayStation NA', 'PlayStation EU', 'Xbox NA', 'Xbox EU']
      },
      {
        field_name: 'Champion Points',
        field_key: 'champion_points',
        field_type: 'number',
        is_required: false,
        display_order: 7
      }
    ]
  },
];

// Field types supported by the system
const FIELD_TYPES = ['text', 'number', 'select', 'multiselect', 'textarea'];

module.exports = {
  GAME_TEMPLATES,
  FIELD_TYPES
}