import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const dbHost = process.env.DB_HOST || '127.0.0.1';
const useSsl = process.env.DB_SSL === 'true'
  || (process.env.DB_SSL !== 'false' && dbHost.includes('tidbcloud.com'));

const DB_CONFIG = {
  host: dbHost,
  port: Number(process.env.DB_PORT || (useSsl ? 4000 : 3306)),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'chien_the_luc',
  waitForConnections: true,
  connectionLimit: Math.max(10, Math.min(50, Number(process.env.DB_POOL_LIMIT || 25))),
  queueLimit: 250,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  connectTimeout: 10000,
  charset: 'utf8mb4',
  allowPublicKeyRetrieval: true,
  ...(useSsl ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
};

export const pool = mysql.createPool(DB_CONFIG);

async function ensureColumn(conn, tableName, columnName, definitionSql) {
  const [rows] = await conn.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [tableName, columnName],
  );
  if (!rows.length) {
    await conn.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definitionSql}`);
  }
}

/**
 * Đảm bảo database và các bảng cốt lõi (users, rooms, room_players, season_states, match_logs)
 * tồn tại khi server khởi động. Không ghi đè bảng đã có dữ liệu.
 */
export async function initDatabase() {
  try {
    const adminConn = await mysql.createConnection({
      host: DB_CONFIG.host,
      port: DB_CONFIG.port,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password,
      charset: 'utf8mb4',
      allowPublicKeyRetrieval: true,
      ...(useSsl ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
    });

    try {
      const safeDb = DB_CONFIG.database.replace(/`/g, '');
      await adminConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${safeDb}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
      );
    } finally {
      await adminConn.end();
    }
  } catch (err) {
    // Trên một số DB cloud (khi database đã được tạo sẵn), user có thể không có quyền CREATE DATABASE
    console.warn('[DB] Bỏ qua bước CREATE DATABASE IF NOT EXISTS:', err.message);
  }

  const conn = await pool.getConnection();
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`users\` (
        \`id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`username\` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`email\` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`display_name\` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`avatar_url\` mediumtext COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`preferred_language\` varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'vi',
        \`password_hash\` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`reset_code\` varchar(128) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`reset_expires_at\` datetime(3) DEFAULT NULL,
        \`system_role\` enum('ADMIN','KING','GOVERNOR','PLAYER') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PLAYER',
        \`is_active\` tinyint(1) NOT NULL DEFAULT '1',
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`last_login_at\` datetime(3) DEFAULT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`users_username_key\` (\`username\`),
        UNIQUE KEY \`users_email_key\` (\`email\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`rooms\` (
        \`id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`code\` varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`name\` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`host_user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`is_private\` tinyint(1) NOT NULL DEFAULT '0',
        \`password_hash\` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`max_players\` tinyint unsigned NOT NULL DEFAULT '6',
        \`status\` enum('WAITING','PLAYING','FINISHED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'WAITING',
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`rooms_code_key\` (\`code\`),
        KEY \`rooms_status_created_idx\` (\`status\`,\`created_at\`),
        KEY \`rooms_host_idx\` (\`host_user_id\`),
        CONSTRAINT \`rooms_host_user_fkey\` FOREIGN KEY (\`host_user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`room_players\` (
        \`room_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`slot_index\` tinyint unsigned NOT NULL DEFAULT '0',
        \`region_code\` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`team_id\` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'FFA',
        \`is_ready\` tinyint(1) NOT NULL DEFAULT '0',
        \`joined_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`room_id\`,\`user_id\`),
        KEY \`room_players_user_idx\` (\`user_id\`),
        CONSTRAINT \`room_players_room_fkey\` FOREIGN KEY (\`room_id\`) REFERENCES \`rooms\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`room_players_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`season_states\` (
        \`id\` int NOT NULL DEFAULT '1',
        \`season_number\` int NOT NULL DEFAULT '1',
        \`state_json\` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`match_logs\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`room_id\` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`title\` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`content\` text COLLATE utf8mb4_unicode_ci NOT NULL,
        \`metadata\` json DEFAULT NULL,
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        KEY \`match_logs_user_idx\` (\`user_id\`),
        KEY \`match_logs_created_idx\` (\`created_at\`),
        CONSTRAINT \`match_logs_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`player_campaign\` (
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`gold\` int unsigned NOT NULL DEFAULT '0',
        \`unlocked_chapters\` tinyint unsigned NOT NULL DEFAULT '1',
        \`cleared_stages\` json NOT NULL,
        \`stage_stars\` json NOT NULL,
        \`troop_upgrades\` json NOT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`user_id\`),
        CONSTRAINT \`player_campaign_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`player_generals\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`role\` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`custom_name\` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`is_unlocked\` tinyint(1) NOT NULL DEFAULT '0',
        \`level\` tinyint unsigned NOT NULL DEFAULT '1',
        \`attack\` int unsigned NOT NULL DEFAULT '55',
        \`defense\` int unsigned NOT NULL DEFAULT '55',
        \`speed\` int unsigned NOT NULL DEFAULT '55',
        \`leadership\` int unsigned NOT NULL DEFAULT '55',
        \`skills\` json NOT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`player_generals_user_role_key\` (\`user_id\`,\`role\`),
        CONSTRAINT \`player_generals_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`player_units\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`unit_id\` enum('ARCHER','INFANTRY','CAVALRY','SIEGE') COLLATE utf8mb4_unicode_ci NOT NULL,
        \`is_unlocked\` tinyint(1) NOT NULL DEFAULT '0',
        \`level\` tinyint unsigned NOT NULL DEFAULT '1',
        \`skills\` json NOT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`player_units_user_unit_key\` (\`user_id\`,\`unit_id\`),
        CONSTRAINT \`player_units_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`match_history\` (
        \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`mode\` enum('campaign','multiplayer') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'campaign',
        \`stage_id\` varchar(32) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`result\` enum('win','lose','draw') COLLATE utf8mb4_unicode_ci NOT NULL,
        \`duration_sec\` int unsigned NOT NULL DEFAULT '0',
        \`troops_killed\` int unsigned NOT NULL DEFAULT '0',
        \`siege_killed\` int unsigned NOT NULL DEFAULT '0',
        \`cities_captured\` int unsigned NOT NULL DEFAULT '0',
        \`troops_lost\` int unsigned NOT NULL DEFAULT '0',
        \`performance_grade\` enum('D','C','B','A','S','SS','SSS') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'B',
        \`performance_score\` int unsigned NOT NULL DEFAULT '0',
        \`team_size\` tinyint unsigned NOT NULL DEFAULT '1',
        \`stars_delta\` tinyint NOT NULL DEFAULT '0',
        \`points_delta\` int NOT NULL DEFAULT '0',
        \`participants_json\` json DEFAULT NULL,
        \`match_summary_json\` json DEFAULT NULL,
        \`played_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        KEY \`match_history_user_played_idx\` (\`user_id\`,\`played_at\`),
        KEY \`match_history_played_idx\` (\`played_at\`),
        KEY \`match_history_grade_idx\` (\`user_id\`,\`performance_grade\`),
        CONSTRAINT \`match_history_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`user_ranks\` (
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`rank_tier\` varchar(24) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SAT',
        \`rank_tier_index\` tinyint unsigned NOT NULL DEFAULT '0',
        \`rank_stars\` int unsigned NOT NULL DEFAULT '0',
        \`rank_points\` int unsigned NOT NULL DEFAULT '0',
        \`peak_rank\` varchar(24) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SAT',
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`user_id\`),
        KEY \`user_ranks_ladder_idx\` (\`rank_tier_index\`,\`rank_stars\`,\`rank_points\`),
        CONSTRAINT \`user_ranks_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`friendships\` (
        \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
        \`requester_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`addressee_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`status\` enum('pending','accepted','blocked') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`friendships_pair_key\` (\`requester_id\`,\`addressee_id\`),
        KEY \`friendships_addressee_status_idx\` (\`addressee_id\`,\`status\`),
        KEY \`friendships_requester_status_idx\` (\`requester_id\`,\`status\`),
        CONSTRAINT \`friendships_requester_fkey\` FOREIGN KEY (\`requester_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`friendships_addressee_fkey\` FOREIGN KEY (\`addressee_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`season_worlds\` (
        \`id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`world_number\` int unsigned NOT NULL,
        \`season_number\` int unsigned NOT NULL DEFAULT '1',
        \`name\` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`mode\` enum('PUBLIC_MATCH','FRIENDS_PRIVATE','SOLO_BOT') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PUBLIC_MATCH',
        \`skill_bracket\` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CHU_HAU',
        \`min_power\` int NOT NULL DEFAULT '0',
        \`max_power\` int NOT NULL DEFAULT '99999',
        \`status\` enum('ACTIVE','UNIFIED','ARCHIVED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
        \`host_user_id\` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`invite_code\` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`champion_user_id\` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`champion_name\` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`champion_region\` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`state_json\` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
        \`started_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`unified_at\` datetime(3) DEFAULT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`season_worlds_number_key\` (\`world_number\`),
        UNIQUE KEY \`season_worlds_invite_key\` (\`invite_code\`),
        KEY \`season_worlds_match_idx\` (\`mode\`,\`status\`,\`skill_bracket\`,\`world_number\`),
        KEY \`season_worlds_host_idx\` (\`host_user_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`season_world_seats\` (
        \`world_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`region_code\` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`display_name\` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`skill_power\` int NOT NULL DEFAULT '100',
        \`rank_tier\` varchar(24) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SAT',
        \`status\` enum('ACTIVE','ELIMINATED','CHAMPION') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
        \`wins\` int unsigned NOT NULL DEFAULT '0',
        \`losses\` int unsigned NOT NULL DEFAULT '0',
        \`draws\` int unsigned NOT NULL DEFAULT '0',
        \`troops_killed\` int unsigned NOT NULL DEFAULT '0',
        \`cities_captured\` int unsigned NOT NULL DEFAULT '0',
        \`max_regions_held\` tinyint unsigned NOT NULL DEFAULT '1',
        \`shield_until\` datetime(3) DEFAULT NULL,
        \`joined_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`eliminated_at\` datetime(3) DEFAULT NULL,
        PRIMARY KEY (\`world_id\`,\`region_code\`),
        UNIQUE KEY \`season_world_seats_world_user_key\` (\`world_id\`,\`user_id\`),
        KEY \`season_world_seats_user_status_idx\` (\`user_id\`,\`status\`),
        CONSTRAINT \`season_world_seats_world_fkey\` FOREIGN KEY (\`world_id\`) REFERENCES \`season_worlds\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`season_world_seats_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`season_trophies\` (
        \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`world_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`world_number\` int unsigned NOT NULL DEFAULT '1',
        \`season_number\` int unsigned NOT NULL DEFAULT '1',
        \`world_name\` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`world_mode\` varchar(24) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PUBLIC_MATCH',
        \`placement\` tinyint unsigned NOT NULL DEFAULT '1',
        \`title_badge\` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`title_tier\` enum('IMPERIAL','GOLD','SILVER','BRONZE','IRON') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'BRONZE',
        \`home_region\` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`regions_peak\` tinyint unsigned NOT NULL DEFAULT '1',
        \`wins\` int unsigned NOT NULL DEFAULT '0',
        \`losses\` int unsigned NOT NULL DEFAULT '0',
        \`troops_killed\` int unsigned NOT NULL DEFAULT '0',
        \`duration_hours\` decimal(8,2) NOT NULL DEFAULT '0.00',
        \`honors_json\` json DEFAULT NULL,
        \`awarded_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`season_trophies_world_user_key\` (\`world_id\`,\`user_id\`),
        KEY \`season_trophies_user_idx\` (\`user_id\`,\`awarded_at\`),
        CONSTRAINT \`season_trophies_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`bot_memories\` (
        \`bot_id\` varchar(48) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`affinity\` int NOT NULL DEFAULT '0',
        \`wins_vs_user\` int unsigned NOT NULL DEFAULT '0',
        \`losses_vs_user\` int unsigned NOT NULL DEFAULT '0',
        \`facts_json\` json DEFAULT NULL,
        \`last_summary\` varchar(240) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`bot_id\`,\`user_id\`),
        KEY \`bot_memories_user_idx\` (\`user_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`chat_groups\` (
        \`id\` varchar(48) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`code\` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`name\` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`avatar_icon\` varchar(16) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '👥',
        \`avatar_url\` mediumtext COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`owner_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`members_json\` json NOT NULL,
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`chat_groups_code_key\` (\`code\`),
        KEY \`chat_groups_updated_idx\` (\`updated_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`chat_messages\` (
        \`id\` varchar(48) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`scope\` enum('DM','GROUP') COLLATE utf8mb4_unicode_ci NOT NULL,
        \`thread_key\` varchar(96) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`sender_id\` varchar(48) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`sender_name\` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`sender_icon\` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT '⚔️',
        \`peer_id\` varchar(48) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`lang\` varchar(12) COLLATE utf8mb4_unicode_ci DEFAULT 'vi',
        \`text\` varchar(320) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        \`meta_json\` json DEFAULT NULL,
        \`recalled\` tinyint(1) NOT NULL DEFAULT '0',
        \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        KEY \`chat_messages_scope_thread_idx\` (\`scope\`,\`thread_key\`,\`created_at\`),
        KEY \`chat_messages_created_idx\` (\`created_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`player_hero_wallet\` (
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`recruit_orders\` int unsigned NOT NULL DEFAULT '3',
        \`chests\` int unsigned NOT NULL DEFAULT '1',
        \`universal_shards\` int unsigned NOT NULL DEFAULT '10',
        \`forge_stones\` int unsigned NOT NULL DEFAULT '15',
        \`revive_elixirs\` int unsigned NOT NULL DEFAULT '2',
        \`ad_revive_date\` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`ad_revive_count\` tinyint unsigned NOT NULL DEFAULT '0',
        \`pity_sr\` tinyint unsigned NOT NULL DEFAULT '0',
        \`pity_ur\` tinyint unsigned NOT NULL DEFAULT '0',
        \`last_event_claim_date\` varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`claimed_stage_rewards\` json DEFAULT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`user_id\`),
        CONSTRAINT \`player_hero_wallet_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`player_heroes\` (
        \`user_id\` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`hero_id\` varchar(48) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`stars\` tinyint unsigned NOT NULL DEFAULT '1',
        \`shards\` int unsigned NOT NULL DEFAULT '0',
        \`weapon_lv\` tinyint unsigned NOT NULL DEFAULT '1',
        \`armor_lv\` tinyint unsigned NOT NULL DEFAULT '1',
        \`relic_lv\` tinyint unsigned NOT NULL DEFAULT '1',
        \`is_fallen\` tinyint(1) NOT NULL DEFAULT '0',
        \`fallen_at\` datetime(3) DEFAULT NULL,
        \`fallen_reason\` varchar(140) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`unlocked_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`user_id\`,\`hero_id\`),
        CONSTRAINT \`player_heroes_user_fkey\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Tự nâng cấp cột cho DB cũ đã tạo trước đó (idempotent)
    await ensureColumn(conn, 'users', 'email', 'varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL');
    await conn.query('ALTER TABLE `users` ADD UNIQUE KEY `users_email_key` (`email`)').catch(() => {});
    await ensureColumn(conn, 'users', 'avatar_url', 'mediumtext COLLATE utf8mb4_unicode_ci DEFAULT NULL');
    await ensureColumn(conn, 'users', 'preferred_language', "varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'vi'");
    await ensureColumn(conn, 'users', 'reset_code', 'varchar(128) COLLATE utf8mb4_unicode_ci DEFAULT NULL');
    await ensureColumn(conn, 'users', 'reset_expires_at', 'datetime(3) DEFAULT NULL');
    await ensureColumn(conn, 'users', 'is_bot', "tinyint(1) NOT NULL DEFAULT '0'");
    await ensureColumn(conn, 'users', 'is_online', "tinyint(1) NOT NULL DEFAULT '0'");
    await ensureColumn(conn, 'users', 'last_seen', 'datetime(3) DEFAULT NULL');
    await ensureColumn(conn, 'player_generals', 'hero_id', 'varchar(48) COLLATE utf8mb4_unicode_ci DEFAULT NULL');
    await ensureColumn(conn, 'player_hero_wallet', 'revive_elixirs', "int unsigned NOT NULL DEFAULT '2'");
    await ensureColumn(conn, 'player_hero_wallet', 'ad_revive_date', 'varchar(16) COLLATE utf8mb4_unicode_ci DEFAULT NULL');
    await ensureColumn(conn, 'player_hero_wallet', 'ad_revive_count', "tinyint unsigned NOT NULL DEFAULT '0'");
    await ensureColumn(conn, 'player_heroes', 'is_fallen', "tinyint(1) NOT NULL DEFAULT '0'");
    await ensureColumn(conn, 'player_heroes', 'fallen_at', 'datetime(3) DEFAULT NULL');
    await ensureColumn(conn, 'player_heroes', 'fallen_reason', 'varchar(140) COLLATE utf8mb4_unicode_ci DEFAULT NULL');

    await ensureColumn(conn, 'match_history', 'performance_grade', "enum('D','C','B','A','S','SS','SSS') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'B'");
  await conn.query("ALTER TABLE match_history MODIFY COLUMN performance_grade enum('D','C','B','A','S','SS','SSS') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'B'").catch(() => {});
    await ensureColumn(conn, 'match_history', 'performance_score', "int unsigned NOT NULL DEFAULT '0'");
    await ensureColumn(conn, 'match_history', 'team_size', "tinyint unsigned NOT NULL DEFAULT '1'");
    await ensureColumn(conn, 'match_history', 'stars_delta', "tinyint NOT NULL DEFAULT '0'");
    await ensureColumn(conn, 'match_history', 'points_delta', "int NOT NULL DEFAULT '0'");
    await ensureColumn(conn, 'match_history', 'participants_json', 'json DEFAULT NULL');
    await ensureColumn(conn, 'match_history', 'match_summary_json', 'json DEFAULT NULL');
    await conn.query(
      "ALTER TABLE `match_history` MODIFY COLUMN `result` enum('win','lose','draw') COLLATE utf8mb4_unicode_ci NOT NULL",
    ).catch(() => {});

    // Đồng bộ tên cột friendships cũ (user_id/friend_id -> requester_id/addressee_id) nếu DB đã tạo từ trước
    const [oldFriendCols] = await conn.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'friendships' AND COLUMN_NAME IN ('user_id','friend_id','requester_id','addressee_id')`,
    );
    const fColSet = new Set(oldFriendCols.map((c) => c.COLUMN_NAME));
    if (fColSet.has('user_id') && !fColSet.has('requester_id')) {
      await conn.query('ALTER TABLE `friendships` CHANGE COLUMN `user_id` `requester_id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL').catch(() => {});
    }
    if (fColSet.has('friend_id') && !fColSet.has('addressee_id')) {
      await conn.query('ALTER TABLE `friendships` CHANGE COLUMN `friend_id` `addressee_id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL').catch(() => {});
    }

    // Bảng cấu hình vận hành hệ thống do ADMIN quản lý (bật/tắt chế độ chơi, bảo trì, thông báo toàn server)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`system_settings\` (
        \`setting_key\` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`value_json\` json NOT NULL,
        \`updated_by\` varchar(36) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
        \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`setting_key\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // Bảng lưu các migration chạy 1 lần duy nhất (ví dụ: dọn sạch các phòng Chiến Khu cũ bị spam trước khi áp luật tối đa 3 phòng/3 chế độ)
    await conn.query(`
      CREATE TABLE IF NOT EXISTS \`app_migrations\` (
        \`id\` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
        \`applied_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    const [migRows] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'worlds_v2_reset_spam_rooms' LIMIT 1");
    if (!migRows.length) {
      await conn.query('DELETE FROM season_worlds').catch(() => {});
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('worlds_v2_reset_spam_rooms')").catch(() => {});
    }
    const [migV3Rows] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'worlds_v3_clean_halfsplit_reset' LIMIT 1");
    if (!migV3Rows.length) {
      await conn.query('DELETE FROM season_worlds').catch(() => {});
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('worlds_v3_clean_halfsplit_reset')").catch(() => {});
    }
    const [migV4Rows] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'worlds_v4_fix_map_adjacency_reset' LIMIT 1");
    if (!migV4Rows.length) {
      await conn.query('DELETE FROM season_worlds').catch(() => {});
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('worlds_v4_fix_map_adjacency_reset')").catch(() => {});
    }
    const [migRankS1Rows] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'rank_s1_cleanup_legacy_bots_v1' LIMIT 1");
    if (!migRankS1Rows.length) {
      // Xóa 24 tài khoản bot seed cũ (bot-01..bot-24 có rank Cao Thủ/Tinh Anh vô lý ở Mùa 1);
      // BXH & Đấu Rank chỉ dùng đồng bộ 34 tài khoản AI Toàn Cầu + người chơi thật.
      await conn.query("DELETE FROM users WHERE is_bot = 1 AND id LIKE 'bot-%'").catch(() => {});
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('rank_s1_cleanup_legacy_bots_v1')").catch(() => {});
    }
    const [migDedupeNamesRows] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'users_dedupe_display_names_v1' LIMIT 1");
    if (!migDedupeNamesRows.length) {
      const [allUsers] = await conn.query(
        'SELECT id, username, display_name FROM users WHERE is_bot = 0 ORDER BY created_at ASC, id ASC',
      );
      const usedNames = new Set();
      for (const u of allUsers || []) {
        const base = String(u.display_name || u.username || '').trim();
        const key = base.toLowerCase();
        if (!usedNames.has(key)) {
          usedNames.add(key);
          continue;
        }
        let n = 1;
        let candidate = `${base} #${n}`.slice(0, 80);
        while (usedNames.has(candidate.toLowerCase())) {
          n += 1;
          candidate = `${base} #${n}`.slice(0, 80);
        }
        usedNames.add(candidate.toLowerCase());
        await conn.query('UPDATE users SET display_name = ? WHERE id = ?', [candidate, u.id]).catch(() => {});
      }
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('users_dedupe_display_names_v1')").catch(() => {});
    }
    const [migDedupeHashV2] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'users_dedupe_display_names_hash_v2' LIMIT 1");
    if (!migDedupeHashV2.length) {
      // Đổi các tên cũ từng bị gắn hậu tố ' (username)' sang định dạng gọn ' #1', ' #2'...
      const [allUsers] = await conn.query(
        'SELECT id, username, display_name FROM users WHERE is_bot = 0 ORDER BY created_at ASC, id ASC',
      );
      const usedNames = new Set(allUsers.map((u) => String(u.display_name || '').trim().toLowerCase()));
      for (const u of allUsers || []) {
        const cur = String(u.display_name || '').trim();
        const suffix = ` (${u.username})`;
        if (!cur.endsWith(suffix)) continue;
        const base = cur.slice(0, -suffix.length).trim();
        if (!base) continue;
        usedNames.delete(cur.toLowerCase());
        let n = 1;
        let candidate = `${base} #${n}`.slice(0, 80);
        while (usedNames.has(candidate.toLowerCase())) {
          n += 1;
          candidate = `${base} #${n}`.slice(0, 80);
        }
        usedNames.add(candidate.toLowerCase());
        await conn.query('UPDATE users SET display_name = ? WHERE id = ?', [candidate, u.id]).catch(() => {});
      }
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('users_dedupe_display_names_hash_v2')").catch(() => {});
    }
    const [migPurgeBotsV2] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'rank_s1_purge_legacy_bots_v2' LIMIT 1");
    if (!migPurgeBotsV2.length) {
      // Dọn dứt điểm 24 acc bot seed cũ từng bị seedBotAccounts() nạp lại khi restart
      await conn.query("DELETE FROM users WHERE is_bot = 1 AND id LIKE 'bot-%'").catch(() => {});
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('rank_s1_purge_legacy_bots_v2')").catch(() => {});
    }
    const [migFounderAdmin] = await conn.query("SELECT 1 FROM app_migrations WHERE id = 'admin_bootstrap_tranlenguyen041104_v1' LIMIT 1");
    if (!migFounderAdmin.length) {
      // Khởi tạo tài khoản ADMIN gốc (chỉ lưu mã băm bcrypt, không lưu mật khẩu thô)
      const adminUser = 'tranlenguyen041104';
      const adminHash = '$2b$10$7KnIkDmtKwkxoi6.VdznwuTtRqWF7MQ.07IJMSrq.AdkxPg4uxFSa';
      const [existingAdm] = await conn.query('SELECT id FROM users WHERE username = ? LIMIT 1', [adminUser]);
      let adminId = existingAdm[0]?.id || null;
      if (adminId) {
        await conn.query(
          "UPDATE users SET password_hash = ?, system_role = 'ADMIN', is_active = 1, is_bot = 0 WHERE id = ?",
          [adminHash, adminId],
        );
      } else {
        adminId = crypto.randomUUID();
        const [dupName] = await conn.query(
          "SELECT id FROM users WHERE LOWER(TRIM(display_name)) = 'quản trị viên' LIMIT 1",
        );
        const displayName = dupName.length ? 'Admin Nguyên' : 'Quản Trị Viên';
        await conn.query(
          `INSERT INTO users (id, username, email, display_name, password_hash, system_role, is_active, is_bot)
           VALUES (?, ?, NULL, ?, ?, 'ADMIN', 1, 0)`,
          [adminId, adminUser, displayName, adminHash],
        );
      }
      await conn.query(
        `INSERT IGNORE INTO user_ranks (user_id, rank_tier, rank_tier_index, rank_stars, rank_points, peak_rank)
         VALUES (?, 'SAT', 0, 0, 0, 'SAT')`,
        [adminId],
      ).catch(() => {});
      await conn.query("INSERT IGNORE INTO app_migrations (id) VALUES ('admin_bootstrap_tranlenguyen041104_v1')").catch(() => {});
    }
  } finally {
    conn.release();
  }
}

export default pool;
