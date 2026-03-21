/* eslint-disable @typescript-eslint/no-explicit-any -- select/from/update chains still use casts for generic table `T` */
import {
  eq,
  and,
  asc,
  desc,
  count as drizzleCount,
  type InferInsertModel,
  type InferSelectModel,
  type SQL,
} from "drizzle-orm";
import type { PgTable, PgColumn } from "drizzle-orm/pg-core";
import { db as appDb } from "../db/client.js";

/** Drizzle database instance type (shared pool + schema). */
export type AppDatabase = typeof appDb;

/** Transaction handle passed to `db.transaction` callbacks. */
export type DrizzleTx = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

export interface OrderByOption {
  column: PgColumn;
  direction?: "asc" | "desc";
}

export interface FindManyOptions {
  where?: SQL | SQL[];
  orderBy?: OrderByOption | OrderByOption[];
  limit?: number;
  offset?: number;
}

// ─── Abstract Base Repository ───

/**
 * Project-agnostic base repository for Drizzle ORM + PostgreSQL.
 *
 * Provides comprehensive CRUD, pagination, count, exists,
 * and transaction support. Override `defaultScope()` to add global
 * filters like soft-delete or tenant scoping.
 *
 * Errors propagate naturally to the global error-handler middleware
 * via `asyncHandler`. No per-method try-catch wrappers needed.
 *
 * Accepts an optional `tx` (transaction handle) on mutating methods
 * so callers can compose multiple repository calls inside a single
 * database transaction.
 *
 * @example
 * ```ts
 * class UserRepository extends BaseRepository<typeof users> {
 *   constructor() {
 *     super(db, users, users.id);
 *   }
 *
 *   protected defaultScope() {
 *     return eq(users.is_deleted, false);
 *   }
 * }
 * ```
 */
export abstract class BaseRepository<T extends PgTable> {
  constructor(
    /** Drizzle database instance (e.g. `drizzle(pool)`) */
    protected readonly db: AppDatabase,
    /** Drizzle table reference */
    protected readonly table: T,
    /** Primary-key column (e.g. `users.id`) */
    protected readonly primaryKey: PgColumn
  ) {}

  // ─── Overridable scope ───

  /**
   * Override to apply a default WHERE clause to every read/count/exists
   * query. Return `undefined` for no default filter.
   *
   * Common uses: soft-delete filtering, tenant scoping, active-only rows.
   */
  protected defaultScope(): SQL | undefined {
    return undefined;
  }

  // ─── Helpers ───

  /** Resolve the executor — uses `tx` when provided, otherwise `this.db`. */
  protected executor(tx?: DrizzleTx) {
    return tx ?? this.db;
  }

  /** Combine SQL conditions with AND, filtering out undefined. */
  protected combineConditions(...conditions: (SQL | undefined)[]): SQL | undefined {
    const valid = conditions.filter(Boolean) as SQL[];
    if (valid.length === 0) return undefined;
    if (valid.length === 1) return valid[0];
    return and(...valid);
  }

  /** Normalize where param (single SQL or SQL[]) into one combined SQL. */
  protected normalizeWhere(where?: SQL | SQL[]): SQL | undefined {
    if (!where) return undefined;
    if (Array.isArray(where)) return this.combineConditions(...where);
    return where;
  }

  /** Build effective WHERE for reads: defaultScope() AND user-provided where. */
  protected effectiveWhere(where?: SQL | SQL[]): SQL | undefined {
    return this.combineConditions(this.defaultScope(), this.normalizeWhere(where));
  }

  // ─── Create ───

  /** Insert a single row and return it. */
  async create(values: InferInsertModel<T>, tx?: DrizzleTx): Promise<InferSelectModel<T>> {
    const exec = this.executor(tx);
    const result = await exec.insert(this.table).values(values).returning();
    return result[0] as InferSelectModel<T>;
  }

  /** Insert multiple rows and return them. */
  async createMany(values: InferInsertModel<T>[], tx?: DrizzleTx): Promise<InferSelectModel<T>[]> {
    if (values.length === 0) return [];
    const exec = this.executor(tx);
    const result = await exec.insert(this.table).values(values).returning();
    return result as InferSelectModel<T>[];
  }

  // ─── Read ───

  /** Find a single row by primary key (respects `defaultScope`). */
  async findById(id: number | string): Promise<InferSelectModel<T> | undefined> {
    return this.findOne(eq(this.primaryKey, id));
  }

  /** Find the first row matching the given condition(s) (respects `defaultScope`). */
  async findOne(where: SQL | SQL[]): Promise<InferSelectModel<T> | undefined> {
    const condition = this.effectiveWhere(where);
    const result = await (
      this.db
        .select()
        .from(this.table as any)
        .where(condition) as any
    ).limit(1);
    return result[0];
  }

  /**
   * Find rows with optional filtering, ordering, and pagination.
   * Always respects `defaultScope`.
   */
  async findMany(options: FindManyOptions = {}): Promise<InferSelectModel<T>[]> {
    const { limit = 100, offset = 0 } = options;
    const condition = this.effectiveWhere(options.where);

    let query = this.db
      .select()
      .from(this.table as any)
      .where(condition) as any;

    if (options.orderBy) {
      const orders = Array.isArray(options.orderBy) ? options.orderBy : [options.orderBy];
      const clauses = orders.map((o) => (o.direction === "desc" ? desc(o.column) : asc(o.column)));
      query = query.orderBy(...clauses);
    }

    return query.limit(limit).offset(offset);
  }

  /** Convenience: find all rows where a specific column equals a value. */
  async findByColumn(column: PgColumn, value: unknown): Promise<InferSelectModel<T>[]> {
    return this.findMany({ where: eq(column, value) });
  }

  // ─── Update ───

  /** Update a row by primary key and return the updated row. */
  async update(
    id: number | string,
    values: Partial<InferInsertModel<T>>,
    tx?: DrizzleTx
  ): Promise<InferSelectModel<T> | undefined> {
    const exec = this.executor(tx);
    const result = await (
      exec
        .update(this.table)
        .set(values as any)
        .where(eq(this.primaryKey, id)) as any
    ).returning();
    return result[0];
  }

  /** Update all rows matching a condition and return them. */
  async updateWhere(
    where: SQL,
    values: Partial<InferInsertModel<T>>,
    tx?: DrizzleTx
  ): Promise<InferSelectModel<T>[]> {
    const exec = this.executor(tx);
    const result = await (
      exec
        .update(this.table)
        .set(values as any)
        .where(where) as any
    ).returning();
    return result;
  }

  // ─── Delete ───

  /** Hard-delete a row by primary key and return it. */
  async delete(id: number | string, tx?: DrizzleTx): Promise<InferSelectModel<T> | undefined> {
    const exec = this.executor(tx);
    const result = await (
      exec.delete(this.table).where(eq(this.primaryKey, id)) as any
    ).returning();
    return result[0];
  }

  /** Hard-delete all rows matching a condition and return them. */
  async deleteWhere(where: SQL, tx?: DrizzleTx): Promise<InferSelectModel<T>[]> {
    const exec = this.executor(tx);
    const result = await (exec.delete(this.table).where(where) as any).returning();
    return result;
  }

  // ─── Aggregation ───

  /** Count rows matching an optional condition (respects `defaultScope`). */
  async count(where?: SQL | SQL[]): Promise<number> {
    const condition = this.effectiveWhere(where);
    const result = await (this.db
      .select({ count: drizzleCount() })
      .from(this.table as any)
      .where(condition) as any);
    return Number(result[0]?.count ?? 0);
  }

  /** Check whether at least one row matches the condition (respects `defaultScope`). */
  async exists(where: SQL | SQL[]): Promise<boolean> {
    const c = await this.count(where);
    return c > 0;
  }

  // ─── Transaction ───

  /** Run a callback inside a database transaction. */
  async transaction<R>(fn: (tx: DrizzleTx) => Promise<R>): Promise<R> {
    return (this.db as any).transaction(fn);
  }
}
