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

export type AppDatabase = typeof appDb;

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

export abstract class BaseRepository<T extends PgTable> {
  constructor(
    protected readonly db: AppDatabase,
    protected readonly table: T,
    protected readonly primaryKey: PgColumn
  ) {}

  protected defaultScope(): SQL | undefined {
    return undefined;
  }

  protected executor(tx?: DrizzleTx) {
    return tx ?? this.db;
  }

  protected combineConditions(...conditions: (SQL | undefined)[]): SQL | undefined {
    const valid = conditions.filter(Boolean) as SQL[];
    if (valid.length === 0) return undefined;
    if (valid.length === 1) return valid[0];
    return and(...valid);
  }

  protected normalizeWhere(where?: SQL | SQL[]): SQL | undefined {
    if (!where) return undefined;
    if (Array.isArray(where)) return this.combineConditions(...where);
    return where;
  }

  protected effectiveWhere(where?: SQL | SQL[]): SQL | undefined {
    return this.combineConditions(this.defaultScope(), this.normalizeWhere(where));
  }

  async create(values: InferInsertModel<T>, tx?: DrizzleTx): Promise<InferSelectModel<T>> {
    const exec = this.executor(tx);
    const result = await exec.insert(this.table).values(values).returning();
    return result[0] as InferSelectModel<T>;
  }

  async createMany(values: InferInsertModel<T>[], tx?: DrizzleTx): Promise<InferSelectModel<T>[]> {
    if (values.length === 0) return [];
    const exec = this.executor(tx);
    const result = await exec.insert(this.table).values(values).returning();
    return result as InferSelectModel<T>[];
  }

  async findById(id: number | string): Promise<InferSelectModel<T> | undefined> {
    return this.findOne(eq(this.primaryKey, id));
  }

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

  async findByColumn(column: PgColumn, value: unknown): Promise<InferSelectModel<T>[]> {
    return this.findMany({ where: eq(column, value) });
  }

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

  async delete(id: number | string, tx?: DrizzleTx): Promise<InferSelectModel<T> | undefined> {
    const exec = this.executor(tx);
    const result = await (
      exec.delete(this.table).where(eq(this.primaryKey, id)) as any
    ).returning();
    return result[0];
  }

  async deleteWhere(where: SQL, tx?: DrizzleTx): Promise<InferSelectModel<T>[]> {
    const exec = this.executor(tx);
    const result = await (exec.delete(this.table).where(where) as any).returning();
    return result;
  }

  async count(where?: SQL | SQL[]): Promise<number> {
    const condition = this.effectiveWhere(where);
    const result = await (this.db
      .select({ count: drizzleCount() })
      .from(this.table as any)
      .where(condition) as any);
    return Number(result[0]?.count ?? 0);
  }

  async exists(where: SQL | SQL[]): Promise<boolean> {
    const c = await this.count(where);
    return c > 0;
  }

  async transaction<R>(fn: (tx: DrizzleTx) => Promise<R>): Promise<R> {
    return (this.db as any).transaction(fn);
  }
}
