import { AllowedFileTypes } from "@/types/DialektFormValidation/audioFileConstraints";
import { HeaderStatus, Range } from "./types.audio";

/**
 * Gets the headers for a specific status.
 * @param status The status of the response.
 * @param contentType The content type of the response.
 * @param totalSize The total size of the response.
 * @param range The range of the response.
 * @returns The headers for the response.
 */
export function getHeadersForStatus(
    status: HeaderStatus,
    contentType: string,
    totalSize: number,
    range?: Range,
) {
    const headers = new Headers();
    switch (status) {
        case "Bad Request":
            headers.set("Content-Type", contentType);
            headers.set("Content-Length", String(totalSize));
            headers.set("Accept-Ranges", "bytes");
            headers.set("Cache-Control", "private, max-age=3600");
            return headers;
        case "Partial Content":
            headers.set("Content-Type", contentType);
            headers.set(
                "Content-Length",
                String(range?.end ? range?.end - range?.start + 1 : 0),
            );
            headers.set(
                "Content-Range",
                `bytes ${range?.start}-${range?.end}/${totalSize}`,
            );
            headers.set("Accept-Ranges", "bytes");
            headers.set("Cache-Control", "private, max-age=3600");
            return headers;
        case "Range Not Satisfiable":
            headers.set("Content-Type", contentType);
            headers.set("Content-Range", `bytes */${totalSize}`);
            headers.set("Accept-Ranges", "bytes");
            return headers;
        default:
            headers.set("Content-Type", contentType);
            headers.set("Content-Range", `bytes */${totalSize}`);
            return headers;
    }
}

/**
 * Retrieves the MIME type for an audio file based on its key.
 * @param key The key of the audio file.
 * @returns The MIME type of the audio file.
 */
export function retrieveAudioMimeType(key: string) {
    const lower = key.toLowerCase();

    const audioFileExtensionRegex = new RegExp(
        `\\.(${AllowedFileTypes.map((type) => type.split("/")[1]).join("|")})$`,
        "i",
    );

    if (!audioFileExtensionRegex.test(lower)) {
        return "application/octet-stream";
    }

    const extension = lower.split(".").pop();

    switch (extension) {
        case "mp3":
            return "audio/mpeg";
        case "wav":
            return "audio/wav";
        case "ogg":
            return "audio/ogg";
        case "webm":
            return "audio/webm";
        case "mpeg":
            return "audio/mpeg";
        default:
            return "application/octet-stream";
    }
}

/**
 * Parses the Range header from the request.
 * @param rangeHeader The Range header from the request.
 * @param totalSize The total size of the audio file.
 * @returns The parsed range or null if invalid.
 */
export function parseRangeHeader(rangeHeader: string, totalSize: number): Range | null {
    const range = Range.safeParse({
        start: 0,
        end: 0,
        s3Range: rangeHeader,
    });

    if (!range.success) {
        return null;
    }

    const audioRangeTimes = rangeHeader.split("=")[1]?.split("-");
    const audioRangeStartTime = audioRangeTimes.at(0)
        ? Number(audioRangeTimes.at(0))
        : null;
    const audioRangeEndTime = audioRangeTimes.at(1)
        ? Number(audioRangeTimes.at(1))
        : null;

    if (!audioRangeStartTime && audioRangeEndTime) {
        if (audioRangeEndTime <= 0) {
            return null;
        }
        const end = totalSize - 1;
        const start = Math.max(0, totalSize - audioRangeEndTime);

        range.data.start = start;
        range.data.end = end;
        range.data.s3Range = `bytes=${start}-${end}`;
        return range.data;
    }

    const start = audioRangeStartTime ?? 0;
    const end = audioRangeEndTime
        ? Math.min(audioRangeEndTime, totalSize - 1)
        : totalSize - 1;

    const isStartInvalid = start < 0 || start >= totalSize;
    const isEndInvalid = end < start;

    if (isStartInvalid || isEndInvalid) {
        range.data.invalidRange = true;
        return range.data;
    }

    range.data.start = start;
    range.data.end = end;
    range.data.s3Range = `bytes=${start}-${end}`;
    range.data.invalidRange = false;

    return range.data;
}
