"use server";

import db from "@/Drizzle";
import { user } from "@/Drizzle/models/auth-schema";
import { dialectWordTable } from "@/Drizzle/models/DialectWord";
import { nationalWordTable } from "@/Drizzle/models/NationalWord";
import { soundFileTable } from "@/Drizzle/models/SoundFile";
import { env } from "@/env";
import { auth, getAdminSession } from "@/lib/auth";
import { s3Client } from "@/lib/s3Client";
import { addDialectWordServer } from "@/types/DialektFormValidation/addDialectWordServer";
import { updateDialectWord } from "@/types/DialektFormValidation/dialectWord";
import { Status } from "@/types/status";
import { GetNumberFromStatus } from "@/utils/enumConverter";
import {
    DeleteObjectCommand,
    DeleteObjectCommandInput,
    PutObjectCommand,
    PutObjectCommandInput,
} from "@aws-sdk/client-s3";
import { count, eq, sql, like, or, and } from "drizzle-orm";
import { headers } from "next/headers";

type GetParams = {
    query: string;
    page: number;
    pageSize: number;
};

export async function GetAllDialectwords({ query, page, pageSize }: GetParams) {
    const paginationSize = pageSize;
    const paginationOffset = (page - 1) * pageSize;

    const caseInsensitiveWordFilter = query
        ? and(
              like(sql`lower(${nationalWordTable.word})`, `%${query}%`),
              eq(dialectWordTable.status, 1), // Only show approved words when searching
          )
        : eq(dialectWordTable.status, 1); // Only show approved words when no search query is provided;

    const rawData = await db
        .select({
            id: dialectWordTable.id,
            word: dialectWordTable.word,
            status: dialectWordTable.status,
            userName: user.name,
            nationalWord: nationalWordTable.word,
            fileName: soundFileTable.fileName,
        })
        .from(dialectWordTable)
        .leftJoin(user, eq(dialectWordTable.userId, user.id))
        .leftJoin(
            nationalWordTable,
            eq(dialectWordTable.nationalWordId, nationalWordTable.id),
        )
        .leftJoin(soundFileTable, eq(dialectWordTable.soundFileId, soundFileTable.id))
        .where(caseInsensitiveWordFilter)
        .limit(paginationSize)
        .offset(paginationOffset);

    const totalResults = await db
        .select({ value: count() })
        .from(dialectWordTable)
        .leftJoin(
            nationalWordTable,
            eq(dialectWordTable.nationalWordId, nationalWordTable.id),
        )
        .where(caseInsensitiveWordFilter);

    return {
        rawData: rawData.map((item) => ({
            ...item,
            // Ensure that the status is one of the defined enum values, defaulting to "pending" if it's not valid
            status: Status.enum.approved,
        })),
        totalResults: Number(totalResults[0].value),
    };
}

export async function CreateDialectWord(data: addDialectWordServer) {
    const currentUser = await auth.api.getSession({
        headers: await headers(),
    });

    if (!currentUser) {
        throw new Error("User must be logged in to create a dialect word.");
    }

    const fileParseResult = addDialectWordServer.safeParse(data);

    if (!fileParseResult.success) {
        throw new Error(
            "Invalid input data: " + JSON.stringify(fileParseResult.error.message),
        );
    }

    // När vi skapar ett nytt ord och det redan finns ett nationellt ord behöver vi ta till vara på NationalWordId
    // och koppla det in inmatade DialectWord ifrån inputen.
    const { dialectWord, nationalWord, audioFile } = data;
    const audioFileName =
        audioFile && audioFile ? Date.now() + "-" + audioFile.name.toLowerCase() : null;
    const existingDialectWord = await db
        .select({ word: dialectWordTable.word })
        .from(dialectWordTable)
        .where(eq(dialectWordTable.word, dialectWord))
        .limit(1);

    const existingNationalWord = await db
        .select({ id: nationalWordTable.id })
        .from(nationalWordTable)
        .where(eq(nationalWordTable.word, nationalWord))
        .limit(1);

    const existingPair = await db
        .select({ id: dialectWordTable.id })
        .from(dialectWordTable)
        .where(
            and(
                eq(dialectWordTable.word, existingDialectWord.at(0)?.word || ""),
                eq(dialectWordTable.nationalWordId, existingNationalWord.at(0)?.id || 0),
            ),
        );

    // Använd en transaktion för att säkerställa att alla steg lyckas eller misslyckas tillsammans
    // transactionen hanterar både skapandet av nationalordet och dialektordet, samt kopplingen mellan dem
    await db.transaction(async (transactionContext) => {
        // Kolla om det redan finns ett nationellt ord som matchar det inmatade, och hämta dess ID

        let nationalWordId = existingNationalWord.at(0)?.id;

        if (existingPair.length > 0) {
            throw new Error(
                "Detta dialektord och nationalord par finns redan i systemet.",
            );
        }

        if (!nationalWordId) {
            // Om det inte finns, skapa ett nytt nationellt ord och hämta dess ID
            const insertedNationalWord = await transactionContext
                .insert(nationalWordTable)
                .values({ word: nationalWord })
                .$returningId();
            nationalWordId = insertedNationalWord[0].id;
        }

        let soundFileId: { id: number } | undefined = undefined;
        if (audioFile && audioFileName) {
            const arraybuffer = await audioFile.arrayBuffer();
            const uploadParams = {
                Bucket: env.S3_BUCKET_NAME,
                Key: audioFileName,
                Body: new Uint8Array(arraybuffer),
                ContentType: audioFile.type,
            } satisfies PutObjectCommandInput;

            const command = new PutObjectCommand(uploadParams);
            await s3Client.send(command);
            soundFileId = (
                await transactionContext
                    .insert(soundFileTable)
                    .values({
                        fileName: audioFileName,
                    })
                    .$returningId()
            ).at(0);
        }

        await transactionContext.insert(dialectWordTable).values({
            word: dialectWord,
            userId: currentUser.user.id,
            nationalWordId: nationalWordId,
            soundFileId: soundFileId ? soundFileId.id : undefined,
            status: GetNumberFromStatus(Status.enum.approved), // Sätter status till "approved" när ett nytt ord skapas
        });
    });
}

export async function UpdateDialectWord(data: updateDialectWord) {
    const currentUser = await auth.api.getSession({
        headers: await headers(),
    });

    if (!currentUser) {
        throw new Error("User must be logged in to update a dialect word.");
    }

    const parsedData = updateDialectWord.safeParse(data);
    console.log("Updating dialect word with data:", data);

    if (!parsedData.success) {
        throw new Error("Ogiltig data: id, dialectWord och nationalWord krävs.");
    }

    // Normalize the input words to ensure consistency in the database.
    const updateWord = parsedData.data;

    try {
        // Check if a dialect word with the given id exists.
        await db.transaction(async (transactionContext) => {
            const existingDialectWord = await transactionContext
                .select({
                    id: dialectWordTable.id,
                    soundFileId: dialectWordTable.soundFileId,
                })
                .from(dialectWordTable)
                .where(eq(dialectWordTable.id, updateWord.id))
                .limit(1);

            if (existingDialectWord.length === 0) {
                throw new Error("Kunde inte hitta dialektordet för det angivna id:t.");
            }

            // Get the ID for the national word (nationalWord) from the nationalWordTable.
            const existingNationalWord = await transactionContext
                .select({ id: nationalWordTable.id })
                .from(nationalWordTable)
                .where(eq(nationalWordTable.word, updateWord.nationalWord))
                .limit(1);

            let nationalWordId = existingNationalWord.at(0)?.id;
            console.log({ updateWord, nationalWordId });

            // If there isn't an existing national word that matches the input, create a new one and use its ID.
            if (!nationalWordId) {
                const insertedNationalWord = await transactionContext
                    .insert(nationalWordTable)
                    .values({ word: updateWord.nationalWord })
                    .$returningId();
                nationalWordId = insertedNationalWord[0].id;
            } else {
                await transactionContext
                    .update(nationalWordTable)
                    .set({ word: updateWord.nationalWord })
                    .where(eq(nationalWordTable.id, nationalWordId));
            }

            // Block duplicate pairs of dialect word and national word.
            const duplicatePair = await transactionContext
                .select({ id: dialectWordTable.id })
                .from(dialectWordTable)
                .where(
                    and(
                        eq(dialectWordTable.word, updateWord.dialectWord),
                        eq(dialectWordTable.nationalWordId, nationalWordId),
                        sql`${dialectWordTable.id} <> ${updateWord.id}`, // Exclude the current row from the duplicate check.
                    ),
                )
                .limit(1);

            if (duplicatePair.length > 0) {
                throw new Error("Det finns redan en identisk rad med dessa ord.");
            }

            let nextSoundFileId: number | null =
                existingDialectWord.at(0)?.soundFileId ?? null;

            // If a new audio file is provided, upload it to S3 and update the soundFileId.
            if (updateWord.audioFile instanceof File && updateWord.audioFile.size > 0) {
                const audioFileName = `${Date.now()}-${updateWord.audioFile.name.toLowerCase()}`;
                const arraybuffer = await updateWord.audioFile.arrayBuffer();
                const uploadParams = {
                    Bucket: env.S3_BUCKET_NAME,
                    Key: audioFileName,
                    Body: new Uint8Array(arraybuffer),
                    ContentType: updateWord.audioFile.type,
                } satisfies PutObjectCommandInput;

                // Upload the new audio file to S3.
                const command = new PutObjectCommand(uploadParams);
                await s3Client.send(command);

                // Insert the new sound file record into the database and get its ID.
                const insertedSoundFile = await transactionContext
                    .insert(soundFileTable)
                    .values({ fileName: audioFileName })
                    .$returningId();
                nextSoundFileId = insertedSoundFile[0].id;

                // Delete the previous sound file from S3 and the database if it exists.
                const currentSoundFileId = existingDialectWord[0]?.soundFileId;
                if (typeof currentSoundFileId === "number") {
                    const previousSoundFile = await transactionContext
                        .select({ fileName: soundFileTable.fileName })
                        .from(soundFileTable)
                        .where(eq(soundFileTable.id, currentSoundFileId))
                        .limit(1);

                    if (previousSoundFile.at(0)?.fileName) {
                        const updateCommandInput = {
                            Bucket: env.S3_BUCKET_NAME,
                            Key: previousSoundFile.at(0)!.fileName,
                        } satisfies PutObjectCommandInput;
                        const updateCommand = new PutObjectCommand(updateCommandInput);
                        await s3Client.send(updateCommand);

                        await transactionContext
                            .update(soundFileTable)
                            .set({ fileName: previousSoundFile.at(0)!.fileName })
                            .where(eq(soundFileTable.id, currentSoundFileId));
                    }
                }
            }

            // If all checks pass, update the dialect word with the new values.
            await transactionContext
                .update(dialectWordTable)
                .set({
                    word: updateWord.dialectWord,
                    nationalWordId,
                    soundFileId: nextSoundFileId ?? null,
                })
                .where(eq(dialectWordTable.id, updateWord.id));
        });
    } catch (error) {
        throw error instanceof Error
            ? error
            : new Error("Ett fel uppstod vid uppdatering av dialektordet.");
    }
    return {
        message: "Word updated successfully",
        data: {
            dialectWord: updateWord.dialectWord,
            nationalWord: updateWord.nationalWord,
        },
    };
}

export async function UpdateDialectWordStatus(dialectWordId: number, newStatus: Status) {
    const currentUser = await getAdminSession();

    if (!currentUser) {
        throw new Error("User must be logged in to update a dialect word.");
    }

    try {
        if (newStatus === Status.enum.approved || newStatus === Status.enum.pending) {
            await db
                .update(dialectWordTable)
                .set({ status: GetNumberFromStatus(newStatus) })
                .where(eq(dialectWordTable.id, dialectWordId));
        }
        if (newStatus === Status.enum.rejected) {
            const wordToDelete = (
                await db
                    .select({
                        soundFileName: soundFileTable.fileName,
                    })
                    .from(dialectWordTable)
                    .leftJoin(
                        soundFileTable,
                        eq(dialectWordTable.soundFileId, soundFileTable.id),
                    )
                    .where(eq(dialectWordTable.id, dialectWordId))
                    .limit(1)
            ).at(0);

            // Om det finns en ljudfil kopplad till ordet, ta bort den från S3
            if (wordToDelete && wordToDelete.soundFileName) {
                const deleteCommandInput = {
                    Bucket: env.S3_BUCKET_NAME,
                    Key: wordToDelete.soundFileName,
                } satisfies DeleteObjectCommandInput;
                const deleteCommand = new DeleteObjectCommand(deleteCommandInput);
                await s3Client.send(deleteCommand);

                await db
                    .delete(dialectWordTable)
                    .where(eq(dialectWordTable.id, dialectWordId));

                await db
                    .delete(soundFileTable)
                    .where(eq(soundFileTable.fileName, wordToDelete.soundFileName));
                return;
            }

            await db
                .delete(dialectWordTable)
                .where(eq(dialectWordTable.id, dialectWordId));
        }
    } catch {
        throw new Error("Ett fel uppstod vid uppdatering av dialektordets status.");
    }
}

export async function SearchDialectWords({ page, pageSize, query }: GetParams) {
    const paginationSize = pageSize;
    const paginationOffset = (page - 1) * pageSize;

    const words = await db
        .select({
            id: dialectWordTable.id,
            word: dialectWordTable.word,
            nationalWord: nationalWordTable.word,
        })
        .from(dialectWordTable)
        .leftJoin(
            nationalWordTable,
            eq(dialectWordTable.nationalWordId, nationalWordTable.id),
        )
        .where(
            or(
                like(dialectWordTable.word, `%${query}%`),
                like(nationalWordTable.word, `%${query}%`),
            ),
        )
        .limit(paginationSize)
        .offset(paginationOffset);

    return words;
}
