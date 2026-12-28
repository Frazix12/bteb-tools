import { v } from "convex/values";
import type { DocumentData } from "../src/features/documents/schema";
import { validateWrite } from "../src/features/documents/document-service";
import type { DocumentType } from "../src/features/documents/types";
import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { convexFail, requireUser } from "./lib/auth";
import { DocumentWriteSchema, parseOrFail } from "./lib/validation";

const documentType = v.union(v.literal("index_sheet"), v.literal("cover_page"));

type StoredDocument = {
	_id: string;
	_creationTime: number;
	ownerId: string;
	type: DocumentType;
	title: string;
	data: DocumentData;
	logoDataUrl: string | null;
	createdAt: number;
	updatedAt: number;
};

function validatedRecord(row: StoredDocument) {
	try {
		const validated = validateWrite({
			type: row.type,
			title: row.title,
			data: row.data,
			logoDataUrl: row.logoDataUrl,
		});
		return {
			id: row._id,
			ownerId: row.ownerId,
			type: row.type,
			title: validated.title,
			data: validated.data,
			logoDataUrl: validated.logoDataUrl,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		};
	} catch {
		throw new Error("Stored document data is invalid.");
	}
}

function validatedStored(row: StoredDocument) {
	try {
		const validated = validateWrite({
			type: row.type,
			title: row.title,
			data: row.data,
			logoDataUrl: row.logoDataUrl,
		});
		return validated;
	} catch {
		throw new Error("Stored document data is invalid.");
	}
}

function recordShape(row: StoredDocument) {
	const record = validatedRecord(row);
	return {
		id: record.id,
		ownerId: record.ownerId,
		type: record.type,
		title: record.title,
		data: record.data,
		logoDataUrl: record.logoDataUrl,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
	};
}

function writeInput(input: {
	type: DocumentType;
	title: string;
	data: unknown;
	logoDataUrl: string | null;
}) {
	try {
		return validateWrite({
			type: input.type,
			title: input.title,
			data: input.data as DocumentData,
			logoDataUrl: input.logoDataUrl,
		});
	} catch (error) {
		throw error instanceof Error ? error : new Error("Invalid document.");
	}
}

async function findOwned(
	ctx: MutationCtx,
	id: string,
	ownerId: string,
) {
	const documentId = ctx.db.normalizeId("documents", id);
	if (!documentId) return null;
	const row = await ctx.db.get(documentId);
	if (!row || row.ownerId !== ownerId) return null;
	return row;
}

export const list = query({
	args: {},
	handler: async (ctx) => {
		const user = await requireUser(ctx);
		const rows = await ctx.db
			.query("documents")
			.withIndex("by_owner_updated", (q) => q.eq("ownerId", user.id))
			.order("desc")
			.collect();
		return rows.map((row) => validatedRecord(row as StoredDocument));
	},
});

export const get = query({
	args: { id: v.string(), type: documentType },
	handler: async (ctx, args) => {
		const user = await requireUser(ctx);
		const documentId = ctx.db.normalizeId("documents", args.id);
		if (!documentId) convexFail("NOT_FOUND", "Document not found.");
		const row = await ctx.db.get(documentId);
		if (!row || row.ownerId !== user.id || row.type !== args.type) {
			convexFail("NOT_FOUND", "Document not found.");
		}
		return recordShape(row as StoredDocument);
	},
});

export const create = mutation({
	args: {
		type: documentType,
		title: v.string(),
		data: v.any(),
		logoDataUrl: v.union(v.string(), v.null()),
	},
	handler: async (ctx, args) => {
		const user = await requireUser(ctx);
		const parsed = parseOrFail(DocumentWriteSchema, args);
		const write = writeInput(parsed);
		const now = Date.now();
		const id = await ctx.db.insert("documents", {
			ownerId: user.id,
			type: write.type,
			title: write.title,
			data: write.data,
			logoDataUrl: write.logoDataUrl,
			createdAt: now,
			updatedAt: now,
		});
		const row = await ctx.db.get(id);
		if (!row) throw new Error("Document insert did not return a row.");
		return recordShape(row as StoredDocument);
	},
});

export const update = mutation({
	args: {
		id: v.string(),
		type: documentType,
		title: v.string(),
		data: v.any(),
		logoDataUrl: v.union(v.string(), v.null()),
	},
	handler: async (ctx, args) => {
		const user = await requireUser(ctx);
		const parsed = parseOrFail(DocumentWriteSchema, args);
		const write = writeInput(parsed);
		const existing = await findOwned(ctx, args.id, user.id);
		if (!existing || existing.type !== write.type) {
			convexFail("NOT_FOUND", "Document not found.");
		}
		await ctx.db.patch(existing._id, {
			title: write.title,
			data: write.data,
			logoDataUrl: write.logoDataUrl,
			updatedAt: Date.now(),
		});
		const row = await ctx.db.get(existing._id);
		if (!row) convexFail("NOT_FOUND", "Document not found.");
		return recordShape(row as StoredDocument);
	},
});

export const duplicate = mutation({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		const user = await requireUser(ctx);
		const source = await findOwned(ctx, args.id, user.id);
		if (!source) convexFail("NOT_FOUND", "Document not found.");
		const validSource = validatedStored(source as StoredDocument);
		const now = Date.now();
		const title = `${validSource.title} (Copy)`;
		const id = await ctx.db.insert("documents", {
			ownerId: user.id,
			type: source.type,
			title,
			data: validSource.data,
			logoDataUrl: validSource.logoDataUrl,
			createdAt: now,
			updatedAt: now,
		});
		const row = await ctx.db.get(id);
		if (!row) throw new Error("Document insert did not return a row.");
		return recordShape(row as StoredDocument);
	},
});

export const remove = mutation({
	args: { id: v.string() },
	handler: async (ctx, args) => {
		const user = await requireUser(ctx);
		const existing = await findOwned(ctx, args.id, user.id);
		if (!existing) convexFail("NOT_FOUND", "Document not found.");
		const record = recordShape(existing as StoredDocument);
		await ctx.db.delete(existing._id);
		return record;
	},
});
