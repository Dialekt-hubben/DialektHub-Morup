import { NextRequest, NextResponse } from "next/server";
import {
    GetObjectCommand,
    HeadObjectCommand,
    S3ServiceException,
} from "@aws-sdk/client-s3";
import { S3_BUCKET_NAME, s3Client } from "@/lib/s3Client";
import { QueryParam } from "./types.audio";
import {
    getHeadersForStatus,
    retrieveAudioMimeType,
    parseRangeHeader,
} from "./utils.audio";

export async function GET(req: NextRequest) {
    if (!S3_BUCKET_NAME) {
        return NextResponse.json({ error: "S3_BUCKET saknas" }, { status: 500 });
    }

    const queryParams = QueryParam.safeParse(req.nextUrl.searchParams.get("key"));
    if (!queryParams.success) {
        return NextResponse.json(
            { error: queryParams.error.issues[0].message },
            { status: 400 },
        );
    }

    const queryParameterKey = queryParams.data;

    try {
        const s3AudioFileDetails = await s3Client.send(
            new HeadObjectCommand({ Bucket: S3_BUCKET_NAME, Key: queryParameterKey }),
        );
        
        const totalSize = s3AudioFileDetails.ContentLength;
        const isTotalSizeUndefinedOrNegative = totalSize === undefined || totalSize < 0;
        if (isTotalSizeUndefinedOrNegative) {
            return NextResponse.json(
                { error: "Kunde inte avgöra filstorlek" },
                { status: 500 },
            );
        }

        const contentType =
            s3AudioFileDetails.ContentType &&
            s3AudioFileDetails.ContentType !== "application/octet-stream"
                ? s3AudioFileDetails.ContentType
                : retrieveAudioMimeType(queryParameterKey);

        const rangeHeader = req.headers.get("range");

        if (!rangeHeader) {
            return new NextResponse(null, {
                status: 400,
                headers: getHeadersForStatus("Bad Request", contentType, totalSize),
            });
        }
        const parsed = parseRangeHeader(rangeHeader, totalSize);
        const isValidRange = !parsed || parsed.invalidRange;
        if (isValidRange) {
            return new NextResponse(null, {
                status: 416,
                headers: getHeadersForStatus(
                    "Range Not Satisfiable",
                    contentType,
                    totalSize,
                ),
            });
        }

        const audioObject = await s3Client.send(
            new GetObjectCommand({
                Bucket: S3_BUCKET_NAME,
                Key: queryParameterKey,
                Range: parsed.s3Range,
            }),
        );

        const webStream = audioObject.Body?.transformToWebStream();
        if (!webStream) {
            return NextResponse.json({ error: "Tom ström från Garage" }, { status: 502 });
        }

        return new NextResponse(webStream, {
            status: 206,
            headers: getHeadersForStatus(
                "Partial Content",
                contentType,
                totalSize,
                parsed,
            ),
        });
    } catch (error) {
        if (error instanceof S3ServiceException) {
            if (
                error.name === "NotFound" ||
                error.name === "NoSuchKey" ||
                error.$metadata.httpStatusCode === 404
            ) {
                return NextResponse.json(
                    { error: "Ljudfilen hittades inte" },
                    { status: 404 },
                );
            }
        }

        console.error("Fel vid hämtning av ljud från Garage:", error);
        return NextResponse.json(
            { error: "Kunde inte strömma ljudfilen" },
            { status: 500 },
        );
    }
}
