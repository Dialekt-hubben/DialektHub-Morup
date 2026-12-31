"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { InputGroup } from "./InputGroup";
import { useForm } from "react-hook-form";
import { addDialectWordClient } from "@/types/DialektFormValidation/dialectWord";
import styles from "./AddWordForm.module.css";
import Link from "next/link";
import { CreateDialectWord } from "@/actions/dialectwords";
import useAudio from "./Audio";
import { FeedbackMessage } from "./FeedbackMessage";
import { useState } from "react";

function AddWordForm() {
    const [isSaved, setIsSaved] = useState(false);
    const {
        recordingSoundFile,
        isRecording,
        startRecording,
        stopRecording,
        playRecording,
    } = useAudio();
    const {
        handleSubmit,
        register,
        formState: { errors },
        setError,
        setValue,
    } = useForm({
        resolver: zodResolver(addDialectWordClient),
    });

    const onSubmit = async (data: addDialectWordClient) => {
        setIsSaved(false);
        try {
            await CreateDialectWord(data);
            setIsSaved(true);
        } catch (error) {
            if (error instanceof Error) {
                setError("root", {
                    message: error.message,
                });
            }
        }
    };

    return (
        <div>
            <form className={styles.addWordForm} onSubmit={handleSubmit(onSubmit)}>
                <h2>Lägg till nytt ord</h2>
                <InputGroup
                    label="Dialekt ord"
                    placeholder="Skriv dialekt ordet här..."
                    {...register("dialectWord")}
                    errorMessage={errors.dialectWord?.message}
                />
                <InputGroup
                    label="Svenskt ord"
                    placeholder="Skriv det svenska ordet här..."
                    {...register("nationalWord")}
                    errorMessage={errors.nationalWord?.message}
                />
                <br />
                <p>Ladda upp en ljudfil eller spela in direkt</p>
                <InputGroup
                    type="file"
                    label="ljud fil"
                    accept="audio/*"
                    placeholder="Upload an audio file..."
                    {...register("audioFile")}
                    errorMessage={errors.audioFile?.message?.toString()}
                />
                {errors.root && <p>{errors.root.message}</p>}
                <div>
                    {!isRecording ? (
                        <button
                            type="button"
                            className="btn primary"
                            onClick={startRecording}>
                            Spela in
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="btn primary"
                            onClick={() =>
                                stopRecording({ setValue, fieldName: "audioFile" })
                            }>
                            Stoppa inspelning
                        </button>
                    )}
                    {recordingSoundFile && (
                        <button
                            type="button"
                            className="btn primary"
                            onClick={() => playRecording()}>
                            Spela upp inspelning
                        </button>
                    )}
                </div>
                <button className="btn primary">Spara ord</button>
                <Link href="/" className="btn primary">
                    Avbryt
                </Link>
                {isSaved && <FeedbackMessage message="Ordet sparades!" />}
            </form>
        </div>
    );
}
export default AddWordForm;
