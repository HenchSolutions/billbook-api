const REF = "#/components/schemas/ApiSuccessEnvelopeBase" as const;

/**
 * OpenAPI 3 `allOf` schema: `{ success, message?, requestId?, data }` where `data` is a `$ref`.
 * Matches `ResponseHelper.success` / `ResponseHelper.created` JSON bodies.
 */
export function successEnvelope(dataRef: string) {
  return {
    allOf: [
      { $ref: REF },
      {
        type: "object" as const,
        properties: { data: { $ref: dataRef } },
        required: ["data"] as const,
      },
    ],
  } as const;
}

type InlineObjectSchema = {
  type: "object";
  properties?: Record<string, unknown>;
  required?: readonly string[];
  oneOf?: readonly unknown[];
  anyOf?: readonly unknown[];
  allOf?: readonly unknown[];
};

/** Same envelope; `data` is an inline object schema (list payloads, composites). */
export function successEnvelopeData(inner: InlineObjectSchema) {
  return {
    allOf: [
      { $ref: REF },
      {
        type: "object" as const,
        properties: { data: inner },
        required: ["data"] as const,
      },
    ],
  } as const;
}

/** `data` is explicitly JSON `null` (e.g. delete-with-message-only responses). */
export function successEnvelopeNullData() {
  return {
    allOf: [
      { $ref: REF },
      {
        type: "object" as const,
        properties: {
          data: {
            type: "object" as const,
            nullable: true,
            description: "Null when the handler returns no resource body",
          },
        },
        required: ["data"] as const,
      },
    ],
  } as const;
}
