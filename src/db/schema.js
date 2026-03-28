/**
 * Schema Builder
 * Provides a fluent API for defining table schemas.
 */

class Column {
  constructor(name, type) {
    this.name = name;
    this.type = type;
    this._nullable = true;
    this._default = undefined;
    this._unique = false;
    this._primary = false;
    this._references = null;
    this._check = null;
  }

  notNull() {
    this._nullable = false;
    return this;
  }

  nullable() {
    this._nullable = true;
    return this;
  }

  default(value) {
    this._default = value;
    return this;
  }

  unique() {
    this._unique = true;
    return this;
  }

  primary() {
    this._primary = true;
    this._nullable = false;
    return this;
  }

  references(table, column = 'id') {
    this._references = { table, column };
    return this;
  }

  onDelete(action) {
    if (this._references) {
      this._references.onDelete = action;
    }
    return this;
  }

  check(expression) {
    this._check = expression;
    return this;
  }

  toSQL() {
    const parts = [`${this.name} ${this.type}`];

    if (this._primary) parts.push('PRIMARY KEY');
    if (!this._nullable && !this._primary) parts.push('NOT NULL');
    if (this._unique) parts.push('UNIQUE');
    if (this._default !== undefined) {
      const val = typeof this._default === 'string' ? `'${this._default}'` : this._default;
      parts.push(`DEFAULT ${val}`);
    }
    if (this._references) {
      let ref = `REFERENCES ${this._references.table}(${this._references.column})`;
      if (this._references.onDelete) ref += ` ON DELETE ${this._references.onDelete}`;
      parts.push(ref);
    }
    if (this._check) parts.push(`CHECK (${this._check})`);

    return parts.join(' ');
  }
}

class TableBuilder {
  constructor(tableName) {
    this.tableName = tableName;
    this.columns = [];
    this._indexes = [];
    this._timestamps = false;
  }

  // Column type helpers
  serial(name) {
    return this._addColumn(name, 'SERIAL');
  }

  bigSerial(name) {
    return this._addColumn(name, 'BIGSERIAL');
  }

  integer(name) {
    return this._addColumn(name, 'INTEGER');
  }

  bigint(name) {
    return this._addColumn(name, 'BIGINT');
  }

  varchar(name, length = 255) {
    return this._addColumn(name, `VARCHAR(${length})`);
  }

  text(name) {
    return this._addColumn(name, 'TEXT');
  }

  boolean(name) {
    return this._addColumn(name, 'BOOLEAN');
  }

  timestamp(name) {
    return this._addColumn(name, 'TIMESTAMP');
  }

  json(name) {
    return this._addColumn(name, 'JSONB');
  }

  decimal(name, precision = 10, scale = 2) {
    return this._addColumn(name, `DECIMAL(${precision}, ${scale})`);
  }

  uuid(name) {
    return this._addColumn(name, 'UUID');
  }

  // Add created_at and updated_at
  timestamps() {
    this.timestamp('created_at').default('NOW()');
    this.timestamp('updated_at').default('NOW()');
    this._timestamps = true;
    return this;
  }

  // Add an index
  index(columns, options = {}) {
    const cols = Array.isArray(columns) ? columns : [columns];
    this._indexes.push({
      columns: cols,
      unique: options.unique || false,
      name: options.name || `idx_${this.tableName}_${cols.join('_')}`,
    });
    return this;
  }

  _addColumn(name, type) {
    const col = new Column(name, type);
    this.columns.push(col);
    return col;
  }

  toSQL() {
    const columnDefs = this.columns.map(c => `  ${c.toSQL()}`).join(',\n');
    const createTable = `CREATE TABLE ${this.tableName} (\n${columnDefs}\n)`;

    const indexStatements = this._indexes.map(idx => {
      const unique = idx.unique ? 'UNIQUE ' : '';
      return `CREATE ${unique}INDEX ${idx.name} ON ${this.tableName} (${idx.columns.join(', ')})`;
    });

    return [createTable, ...indexStatements];
  }
}

class Schema {
  constructor() {
    this.tables = new Map();
  }

  create(tableName, callback) {
    const builder = new TableBuilder(tableName);
    callback(builder);
    this.tables.set(tableName, builder);
    return builder.toSQL();
  }

  drop(tableName) {
    this.tables.delete(tableName);
    return `DROP TABLE IF EXISTS ${tableName}`;
  }

  dropCascade(tableName) {
    this.tables.delete(tableName);
    return `DROP TABLE IF EXISTS ${tableName} CASCADE`;
  }

  hasTable(tableName) {
    return this.tables.has(tableName);
  }
}

module.exports = { Column, TableBuilder, Schema };
