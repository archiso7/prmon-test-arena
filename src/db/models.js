/**
 * Model Definitions
 * Thin wrappers around the query builder for domain objects.
 */

class BaseModel {
  constructor(db, tableName) {
    this.db = db;
    this.tableName = tableName;
  }

  query() {
    return this.db.table(this.tableName);
  }

  async findById(id) {
    return this.query().where('id', id).first();
  }

  async findAll(options = {}) {
    let q = this.query();
    if (options.limit) q = q.limit(options.limit);
    if (options.offset) q = q.offset(options.offset);
    if (options.orderBy) q = q.orderBy(options.orderBy, options.order || 'ASC');
    return q.get();
  }

  async create(data) {
    return this.query().insert(data);
  }

  async update(id, data) {
    return this.query().where('id', id).update(data);
  }

  async destroy(id) {
    return this.query().where('id', id).delete();
  }

  async count() {
    return this.query().count();
  }
}

class Trainer extends BaseModel {
  constructor(db) {
    super(db, 'trainers');
  }

  async findByUsername(username) {
    return this.query().where('username', username).first();
  }

  async findByEmail(email) {
    return this.query().where('email', email).first();
  }

  async getLeaderboard(limit = 10) {
    return this.query()
      .select('id', 'username', 'display_name', 'level', 'experience')
      .orderBy('experience', 'DESC')
      .limit(limit)
      .get();
  }

  async addExperience(id, xp) {
    const trainer = await this.findById(id);
    if (!trainer) throw new Error(`Trainer ${id} not found`);

    const newXP = (trainer.experience || 0) + xp;
    const newLevel = Math.floor(newXP / 100) + 1;

    return this.update(id, {
      experience: newXP,
      level: newLevel,
      updated_at: new Date().toISOString(),
    });
  }
}

class PRmon extends BaseModel {
  constructor(db) {
    super(db, 'prmons');
  }

  async findByTrainer(trainerId) {
    return this.query()
      .where('trainer_id', trainerId)
      .orderBy('caught_at', 'DESC')
      .get();
  }

  async findByType(type) {
    return this.query().where('type', type).get();
  }

  async findByRarity(rarity) {
    return this.query().where('rarity', rarity).get();
  }

  async getTrainerCollection(trainerId) {
    return this.query()
      .select('type', 'COUNT(*) as count', 'AVG(hp) as avg_hp')
      .where('trainer_id', trainerId)
      .groupBy('type')
      .orderBy('count', 'DESC')
      .get();
  }

  static calculateStats(diffStats) {
    const totalChanges = diffStats.additions + diffStats.deletions;
    return {
      hp: Math.min(200, 50 + totalChanges),
      attack: Math.min(150, 30 + diffStats.additions),
      defense: Math.min(150, 30 + diffStats.deletions),
      speed: Math.max(10, 100 - Math.floor(totalChanges / 10)),
      rarity: totalChanges > 500 ? 'legendary'
            : totalChanges > 200 ? 'rare'
            : totalChanges > 50 ? 'uncommon'
            : 'common',
    };
  }
}

class Review extends BaseModel {
  constructor(db) {
    super(db, 'reviews');
  }

  async findByPR(owner, repo, prNumber) {
    return this.query()
      .where('repo_owner', owner)
      .where('repo_name', repo)
      .where('pr_number', prNumber)
      .first();
  }

  async getActiveReviews(reviewerId) {
    return this.query()
      .where('reviewer_id', reviewerId)
      .where('status', 'in_progress')
      .orderBy('started_at', 'DESC')
      .get();
  }

  async complete(id, xpEarned) {
    return this.update(id, {
      status: 'completed',
      xp_earned: xpEarned,
      completed_at: new Date().toISOString(),
    });
  }

  async getReviewStats(reviewerId) {
    return this.query()
      .select(
        'COUNT(*) as total_reviews',
        'SUM(xp_earned) as total_xp',
        'AVG(difficulty) as avg_difficulty',
        "COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed"
      )
      .where('reviewer_id', reviewerId)
      .first();
  }
}

module.exports = { BaseModel, Trainer, PRmon, Review };
