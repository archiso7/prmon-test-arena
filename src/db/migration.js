/**
 * Migration Runner
 * Handles database schema migrations with up/down support.
 */

class Migration {
  constructor(db) {
    this.db = db;
    this.migrationsTable = '_migrations';
  }

  // Ensure the migrations tracking table exists
  async ensureMigrationsTable() {
    await this.db.raw(`
      CREATE TABLE IF NOT EXISTS ${this.migrationsTable} (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        batch INTEGER NOT NULL,
        executed_at TIMESTAMP DEFAULT NOW()
      )
    `);
  }

  // Get list of already-run migrations
  async getExecuted() {
    await this.ensureMigrationsTable();
    const result = await this.db.raw(
      `SELECT name, batch FROM ${this.migrationsTable} ORDER BY id ASC`
    );
    return result.rows;
  }

  // Get current batch number
  async getCurrentBatch() {
    const result = await this.db.raw(
      `SELECT COALESCE(MAX(batch), 0) as batch FROM ${this.migrationsTable}`
    );
    return result.rows[0]?.batch || 0;
  }

  // Run all pending migrations
  async runPending() {
    const executed = await this.getExecuted();
    const executedNames = new Set(executed.map(m => m.name));
    const pending = this._getDefinedMigrations().filter(m => !executedNames.has(m.name));

    if (pending.length === 0) {
      return { migrated: [], batch: await this.getCurrentBatch() };
    }

    const batch = (await this.getCurrentBatch()) + 1;
    const migrated = [];

    for (const migration of pending) {
      await this.db.transaction(async (trx) => {
        await migration.up(trx);
        await trx.raw(
          `INSERT INTO ${this.migrationsTable} (name, batch) VALUES ($1, $2)`,
          [migration.name, batch]
        );
      });
      migrated.push(migration.name);
    }

    return { migrated, batch };
  }

  // Rollback the last batch
  async rollbackLast() {
    const currentBatch = await this.getCurrentBatch();
    if (currentBatch === 0) return { rolledBack: [], batch: 0 };

    const result = await this.db.raw(
      `SELECT name FROM ${this.migrationsTable} WHERE batch = $1 ORDER BY id DESC`,
      [currentBatch]
    );

    const rolledBack = [];
    const allMigrations = this._getDefinedMigrations();

    for (const row of result.rows) {
      const migration = allMigrations.find(m => m.name === row.name);
      if (migration) {
        await this.db.transaction(async (trx) => {
          await migration.down(trx);
          await trx.raw(
            `DELETE FROM ${this.migrationsTable} WHERE name = $1`,
            [row.name]
          );
        });
        rolledBack.push(row.name);
      }
    }

    return { rolledBack, batch: currentBatch };
  }

  // Define migrations inline (in production, these would be loaded from files)
  _getDefinedMigrations() {
    return [
      {
        name: '001_create_trainers',
        async up(trx) {
          await trx.raw(`
            CREATE TABLE trainers (
              id SERIAL PRIMARY KEY,
              username VARCHAR(100) NOT NULL UNIQUE,
              email VARCHAR(255) NOT NULL UNIQUE,
              display_name VARCHAR(200),
              avatar_url TEXT,
              level INTEGER DEFAULT 1,
              experience INTEGER DEFAULT 0,
              created_at TIMESTAMP DEFAULT NOW(),
              updated_at TIMESTAMP DEFAULT NOW()
            )
          `);
        },
        async down(trx) {
          await trx.raw('DROP TABLE IF EXISTS trainers');
        },
      },
      {
        name: '002_create_prmons',
        async up(trx) {
          await trx.raw(`
            CREATE TABLE prmons (
              id SERIAL PRIMARY KEY,
              trainer_id INTEGER REFERENCES trainers(id) ON DELETE CASCADE,
              name VARCHAR(200) NOT NULL,
              type VARCHAR(50) NOT NULL,
              hp INTEGER DEFAULT 100,
              attack INTEGER DEFAULT 50,
              defense INTEGER DEFAULT 50,
              speed INTEGER DEFAULT 50,
              rarity VARCHAR(20) DEFAULT 'common',
              caught_at TIMESTAMP DEFAULT NOW()
            )
          `);
          await trx.raw('CREATE INDEX idx_prmons_trainer ON prmons(trainer_id)');
          await trx.raw('CREATE INDEX idx_prmons_type ON prmons(type)');
        },
        async down(trx) {
          await trx.raw('DROP TABLE IF EXISTS prmons');
        },
      },
      {
        name: '003_create_reviews',
        async up(trx) {
          await trx.raw(`
            CREATE TABLE reviews (
              id SERIAL PRIMARY KEY,
              pr_number INTEGER NOT NULL,
              repo_owner VARCHAR(100) NOT NULL,
              repo_name VARCHAR(100) NOT NULL,
              reviewer_id INTEGER REFERENCES trainers(id),
              prmon_id INTEGER REFERENCES prmons(id),
              status VARCHAR(20) DEFAULT 'pending',
              difficulty INTEGER DEFAULT 1,
              xp_earned INTEGER DEFAULT 0,
              started_at TIMESTAMP DEFAULT NOW(),
              completed_at TIMESTAMP
            )
          `);
          await trx.raw('CREATE INDEX idx_reviews_pr ON reviews(repo_owner, repo_name, pr_number)');
          await trx.raw('CREATE INDEX idx_reviews_reviewer ON reviews(reviewer_id)');
        },
        async down(trx) {
          await trx.raw('DROP TABLE IF EXISTS reviews');
        },
      },
    ];
  }
}

module.exports = { Migration };
