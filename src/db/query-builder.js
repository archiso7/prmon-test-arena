/**
 * Fluent Query Builder
 * Builds SQL queries with a chainable API.
 */

class QueryBuilder {
  constructor(tableName, pool) {
    this.tableName = tableName;
    this.pool = pool;
    this._select = ['*'];
    this._where = [];
    this._orderBy = [];
    this._groupBy = [];
    this._having = [];
    this._joins = [];
    this._limit = null;
    this._offset = null;
    this._params = [];
    this._paramIndex = 0;
  }

  // SELECT columns
  select(...columns) {
    this._select = columns.length > 0 ? columns.flat() : ['*'];
    return this;
  }

  // WHERE clause
  where(column, operator, value) {
    if (value === undefined) {
      value = operator;
      operator = '=';
    }
    this._paramIndex++;
    this._where.push({ column, operator, paramIndex: this._paramIndex, type: 'AND' });
    this._params.push(value);
    return this;
  }

  // OR WHERE
  orWhere(column, operator, value) {
    if (value === undefined) {
      value = operator;
      operator = '=';
    }
    this._paramIndex++;
    this._where.push({ column, operator, paramIndex: this._paramIndex, type: 'OR' });
    this._params.push(value);
    return this;
  }

  // WHERE IN
  whereIn(column, values) {
    const placeholders = values.map(() => {
      this._paramIndex++;
      return `$${this._paramIndex}`;
    });
    this._where.push({
      raw: `${column} IN (${placeholders.join(', ')})`,
      type: 'AND',
    });
    this._params.push(...values);
    return this;
  }

  // WHERE NULL
  whereNull(column) {
    this._where.push({ raw: `${column} IS NULL`, type: 'AND' });
    return this;
  }

  // WHERE NOT NULL
  whereNotNull(column) {
    this._where.push({ raw: `${column} IS NOT NULL`, type: 'AND' });
    return this;
  }

  // WHERE BETWEEN
  whereBetween(column, min, max) {
    this._paramIndex++;
    const minIdx = this._paramIndex;
    this._paramIndex++;
    const maxIdx = this._paramIndex;
    this._where.push({
      raw: `${column} BETWEEN $${minIdx} AND $${maxIdx}`,
      type: 'AND',
    });
    this._params.push(min, max);
    return this;
  }

  // JOIN
  join(table, leftCol, operator, rightCol) {
    this._joins.push({ type: 'INNER JOIN', table, leftCol, operator, rightCol });
    return this;
  }

  // LEFT JOIN
  leftJoin(table, leftCol, operator, rightCol) {
    this._joins.push({ type: 'LEFT JOIN', table, leftCol, operator, rightCol });
    return this;
  }

  // RIGHT JOIN
  rightJoin(table, leftCol, operator, rightCol) {
    this._joins.push({ type: 'RIGHT JOIN', table, leftCol, operator, rightCol });
    return this;
  }

  // ORDER BY
  orderBy(column, direction = 'ASC') {
    this._orderBy.push({ column, direction: direction.toUpperCase() });
    return this;
  }

  // GROUP BY
  groupBy(...columns) {
    this._groupBy.push(...columns.flat());
    return this;
  }

  // HAVING
  having(column, operator, value) {
    this._paramIndex++;
    this._having.push({ column, operator, paramIndex: this._paramIndex });
    this._params.push(value);
    return this;
  }

  // LIMIT
  limit(n) {
    this._limit = n;
    return this;
  }

  // OFFSET
  offset(n) {
    this._offset = n;
    return this;
  }

  // Build WHERE clause string
  _buildWhereClause() {
    if (this._where.length === 0) return '';

    const conditions = this._where.map((w, i) => {
      const prefix = i === 0 ? 'WHERE' : w.type;
      if (w.raw) return `${prefix} ${w.raw}`;
      return `${prefix} ${w.column} ${w.operator} $${w.paramIndex}`;
    });

    return conditions.join(' ');
  }

  // Build JOIN clause
  _buildJoinClause() {
    return this._joins
      .map(j => `${j.type} ${j.table} ON ${j.leftCol} ${j.operator} ${j.rightCol}`)
      .join(' ');
  }

  // Build full SELECT query
  toSQL() {
    const parts = [
      `SELECT ${this._select.join(', ')}`,
      `FROM ${this.tableName}`,
    ];

    if (this._joins.length) parts.push(this._buildJoinClause());
    if (this._where.length) parts.push(this._buildWhereClause());
    if (this._groupBy.length) parts.push(`GROUP BY ${this._groupBy.join(', ')}`);
    if (this._having.length) {
      const havings = this._having
        .map(h => `${h.column} ${h.operator} $${h.paramIndex}`)
        .join(' AND ');
      parts.push(`HAVING ${havings}`);
    }
    if (this._orderBy.length) {
      parts.push(`ORDER BY ${this._orderBy.map(o => `${o.column} ${o.direction}`).join(', ')}`);
    }
    if (this._limit !== null) parts.push(`LIMIT ${this._limit}`);
    if (this._offset !== null) parts.push(`OFFSET ${this._offset}`);

    return { sql: parts.join(' '), params: this._params };
  }

  // Execute SELECT
  async get() {
    const { sql, params } = this.toSQL();
    const conn = await this.pool.acquire();
    try {
      const result = await conn.query(sql, params);
      return result.rows;
    } finally {
      this.pool.release(conn);
    }
  }

  // Get first result
  async first() {
    this._limit = 1;
    const rows = await this.get();
    return rows[0] || null;
  }

  // COUNT
  async count(column = '*') {
    this._select = [`COUNT(${column}) as count`];
    const rows = await this.get();
    return parseInt(rows[0]?.count || 0, 10);
  }

  // INSERT
  async insert(data) {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = values.map((_, i) => `$${i + 1}`);

    const sql = `INSERT INTO ${this.tableName} (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`;
    const conn = await this.pool.acquire();
    try {
      const result = await conn.query(sql, values);
      return result.rows[0];
    } finally {
      this.pool.release(conn);
    }
  }

  // BULK INSERT
  async insertMany(dataArray) {
    if (!dataArray.length) return [];

    const columns = Object.keys(dataArray[0]);
    const allValues = [];
    const rowPlaceholders = [];

    dataArray.forEach((data, rowIdx) => {
      const placeholders = columns.map((_, colIdx) => {
        return `$${rowIdx * columns.length + colIdx + 1}`;
      });
      rowPlaceholders.push(`(${placeholders.join(', ')})`);
      allValues.push(...columns.map(col => data[col]));
    });

    const sql = `INSERT INTO ${this.tableName} (${columns.join(', ')}) VALUES ${rowPlaceholders.join(', ')} RETURNING *`;
    const conn = await this.pool.acquire();
    try {
      const result = await conn.query(sql, allValues);
      return result.rows;
    } finally {
      this.pool.release(conn);
    }
  }

  // UPDATE
  async update(data) {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const setClauses = columns.map((col, i) => `${col} = $${i + 1}`);

    // Adjust WHERE param indices
    const whereParams = [...this._params];
    const adjustedWhere = this._where.map(w => {
      if (w.raw) return w;
      return { ...w, paramIndex: w.paramIndex + columns.length };
    });

    const allParams = [...values, ...whereParams];
    const oldWhere = this._where;
    this._where = adjustedWhere;
    const whereClause = this._buildWhereClause();
    this._where = oldWhere;

    const sql = `UPDATE ${this.tableName} SET ${setClauses.join(', ')} ${whereClause} RETURNING *`;
    const conn = await this.pool.acquire();
    try {
      const result = await conn.query(sql, allParams);
      return result.rows;
    } finally {
      this.pool.release(conn);
    }
  }

  // DELETE
  async delete() {
    const whereClause = this._buildWhereClause();
    const sql = `DELETE FROM ${this.tableName} ${whereClause} RETURNING *`;
    const conn = await this.pool.acquire();
    try {
      const result = await conn.query(sql, this._params);
      return result.rows;
    } finally {
      this.pool.release(conn);
    }
  }

  // UPSERT (INSERT ... ON CONFLICT)
  async upsert(data, conflictColumns, updateColumns) {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = values.map((_, i) => `$${i + 1}`);

    const updates = (updateColumns || columns.filter(c => !conflictColumns.includes(c)))
      .map(col => `${col} = EXCLUDED.${col}`);

    const sql = [
      `INSERT INTO ${this.tableName} (${columns.join(', ')})`,
      `VALUES (${placeholders.join(', ')})`,
      `ON CONFLICT (${conflictColumns.join(', ')})`,
      `DO UPDATE SET ${updates.join(', ')}`,
      'RETURNING *',
    ].join(' ');

    const conn = await this.pool.acquire();
    try {
      const result = await conn.query(sql, values);
      return result.rows[0];
    } finally {
      this.pool.release(conn);
    }
  }
}

module.exports = { QueryBuilder };
