import { type AuthLabels } from "./labels.js";
/**
 * The middle square of a picture, small. Drawing it again also leaves behind
 * what a camera writes into a file (where it was taken, with what).
 */
export declare function smallSquare(file: Blob): Promise<string>;
/** The person's picture, or their initials, and the way to change it. */
export declare function PictureField({ image, name, labels, classes: c, onChange, }: {
    image: string | null;
    name: string;
    labels?: AuthLabels;
    classes: {
        buttonQuiet: string;
        textAction: string;
        hint: string;
        error: string;
    };
    /** Keeps it (or takes it away, with null). Resolves to a sentence when that failed. */
    onChange: (image: string | null) => Promise<string | null>;
}): import("react").JSX.Element;
//# sourceMappingURL=picture-field.d.ts.map