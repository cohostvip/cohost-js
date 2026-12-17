
export interface CohostErrorProps {
    /**
     * Optional error code.
     * @default undefined
     */
    errorCode?: string;

    /**
     * Optional status code.
     * @default undefined
     */
    statusCode?: number;

    /** Server-provided error details (`error.details` in the API error body), when present. */
    details?: unknown;

    /** The parsed error response body, when the API returned one. */
    body?: unknown;
};

export class CohostError extends Error {
    errorCode: string | undefined;
    statusCode: number | undefined;
    /** Server-provided error details, e.g. `{ eventId }` for `NOT_A_SERIES`. */
    details: unknown;
    /** The parsed error response body, when the API returned one. */
    body: unknown;

    /**
     * Custom error class for Cohost SDK errors.
     * @param message - The error message.
     */
    constructor(message: string, props?: CohostErrorProps) {
        // Call the parent constructor with the message
        super(message);

        // Set the name of the error to "CohostError"
        this.name = "CohostError";

        // Set the error code if provided
        this.errorCode = props?.errorCode;
        // Set the status code if provided
        this.statusCode = props?.statusCode;
        this.details = props?.details;
        this.body = props?.body;
    }

    static fromError(err: Error, props?: CohostErrorProps): CohostError {
        // Create a new CohostError instance from an existing error
        return new CohostError(err.message, {
            ...props,
            errorCode: props?.errorCode || err.name,
        });
    }

}




