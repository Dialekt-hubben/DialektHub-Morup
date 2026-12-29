import z from "zod";

export const Range = z.object({
    start: z.number().nonnegative(),
    end: z.number().nonnegative(),
    s3Range: z
        .string()
        .trim()
        .regex(/^bytes=(\d*)-(\d*)$/i),
    invalidRange: z.boolean().default(false),
});
export type Range = z.infer<typeof Range>;

export const QueryParam = z
    .string()
    .trim()
    .regex(/^(?!\/|\.\.)[\s\S]*$/i, "Ogiltig nyckel")
    .nonempty("Nyckel är obligatorisk");

export type QueryParam = z.infer<typeof QueryParam>;

export const HeaderStatus = z.enum([
    "Bad Request",
    "Partial Content",
    "Range Not Satisfiable",
]);
export type HeaderStatus = z.infer<typeof HeaderStatus>;
