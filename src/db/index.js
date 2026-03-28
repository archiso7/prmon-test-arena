/**
 * Database Layer - Main Entry Point
 * Replaces the old ORM with a fluent query builder pattern.
 */

const { QueryBuilder } = require('./query-builder');
const { ConnectionPool } = require('./connection-pool');
const { Migration } = require('./migration');
const { Schema } = require('./schema');

class Database {
  constructor(config = {}) {
    this.config = {
      host: config.host || 'localhost',
      port: config.port || 5432,
      database: config.database || 'prmon_test',
      poolMin: config.poolMin || 2,
      poolMax: config.poolMax || 10,
      debug: config.debug || false,
    };

    this.pool = null;
    this.schema = new Schema();
    this.migrations = [];
  }

  // Connect to the database
  async connect() {
    this.pool = new ConnectionPool(this.config);
    await this.pool.initialize();

    if (this.config.debug) {
      console.log(`Connected to ${this.config.host}:${this.config.port}/${this.config.database}`);
    }

    return this;
  }

  // Disconnect
  async disconnect() {
    if (this.pool) {
      await this.pool.drain();
      this.pool = null;
    }
  }

  // Start a query builder for a table
  table(tableName) {
    if (!this.pool) {
      throw new Error('Database not connected. Call .connect() first.');
    }
    return new QueryBuilder(tableName, this.pool);
  }

  // Raw query execution
  async raw(sql, params = []) {
    if (!this.pool) {
      throw new Error('Database not connected. Call .connect() first.');
    }
    const connection = await this.pool.acquire();
    try {
      return await connection.query(sql, params);
    } finally {
      this.pool.release(connection);
    }
  }

  // Transaction support
  async transaction(callback) {
    const connection = await this.pool.acquire();
    try {
      await connection.query('BEGIN');
      const result = await callback({
        table: (name) => new QueryBuilder(name, { acquire: () => connection, release: () => {} }),
        raw: (sql, params) => connection.query(sql, params),
      });
      await connection.query('COMMIT');
      return result;
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    } finally {
      this.pool.release(connection);
    }
  }

  // Run pending migrations
  async migrate() {
    const migration = new Migration(this);
    return migration.runPending();
  }

  // Rollback last migration
  async rollback() {
    const migration = new Migration(this);
    return migration.rollbackLast();
  }
}

// Factory function
function createDatabase(config) {
  return new Database(config);
}

module.exports = { Database, createDatabase };
