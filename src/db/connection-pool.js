/**
 * Connection Pool Manager
 * Manages a pool of database connections with acquire/release semantics.
 */

class Connection {
  constructor(id, config) {
    this.id = id;
    this.config = config;
    this.inUse = false;
    this.createdAt = Date.now();
    this.lastUsedAt = null;
    this.queryCount = 0;
  }

  async query(sql, params = []) {
    this.lastUsedAt = Date.now();
    this.queryCount++;

    // Simulate query execution (replace with real driver in production)
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ rows: [], rowCount: 0, command: sql.split(' ')[0] });
      }, 1);
    });
  }

  async ping() {
    try {
      await this.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }
}

class ConnectionPool {
  constructor(config) {
    this.config = config;
    this.minSize = config.poolMin || 2;
    this.maxSize = config.poolMax || 10;
    this.connections = [];
    this.waitQueue = [];
    this.initialized = false;
    this.stats = {
      totalAcquired: 0,
      totalReleased: 0,
      totalCreated: 0,
      peakUsage: 0,
    };
  }

  async initialize() {
    // Pre-create minimum connections
    for (let i = 0; i < this.minSize; i++) {
      const conn = await this._createConnection();
      this.connections.push(conn);
    }
    this.initialized = true;
    this.stats.totalCreated = this.minSize;
  }

  async _createConnection() {
    const id = `conn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const conn = new Connection(id, this.config);
    return conn;
  }

  async acquire() {
    if (!this.initialized) {
      throw new Error('Pool not initialized. Call initialize() first.');
    }

    // Try to find an idle connection
    const idle = this.connections.find(c => !c.inUse);
    if (idle) {
      idle.inUse = true;
      idle.lastUsedAt = Date.now();
      this.stats.totalAcquired++;
      this._updatePeakUsage();
      return idle;
    }

    // Create a new connection if under max
    if (this.connections.length < this.maxSize) {
      const conn = await this._createConnection();
      conn.inUse = true;
      this.connections.push(conn);
      this.stats.totalCreated++;
      this.stats.totalAcquired++;
      this._updatePeakUsage();
      return conn;
    }

    // Wait for a connection to be released
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        const idx = this.waitQueue.findIndex(w => w.resolve === resolve);
        if (idx !== -1) this.waitQueue.splice(idx, 1);
        reject(new Error('Connection acquire timeout (30s)'));
      }, 30000);

      this.waitQueue.push({ resolve, reject, timeout });
    });
  }

  release(connection) {
    connection.inUse = false;
    this.stats.totalReleased++;

    // If someone is waiting, give them this connection
    if (this.waitQueue.length > 0) {
      const waiter = this.waitQueue.shift();
      clearTimeout(waiter.timeout);
      connection.inUse = true;
      this.stats.totalAcquired++;
      waiter.resolve(connection);
    }
  }

  async drain() {
    // Reject all waiters
    for (const waiter of this.waitQueue) {
      clearTimeout(waiter.timeout);
      waiter.reject(new Error('Pool is draining'));
    }
    this.waitQueue = [];

    // Wait for in-use connections to be released
    const maxWait = 10000;
    const start = Date.now();
    while (this.connections.some(c => c.inUse) && Date.now() - start < maxWait) {
      await new Promise(r => setTimeout(r, 100));
    }

    this.connections = [];
    this.initialized = false;
  }

  _updatePeakUsage() {
    const inUse = this.connections.filter(c => c.inUse).length;
    if (inUse > this.stats.peakUsage) {
      this.stats.peakUsage = inUse;
    }
  }

  getStats() {
    return {
      ...this.stats,
      totalConnections: this.connections.length,
      idleConnections: this.connections.filter(c => !c.inUse).length,
      activeConnections: this.connections.filter(c => c.inUse).length,
      waitingRequests: this.waitQueue.length,
    };
  }
}

module.exports = { Connection, ConnectionPool };
