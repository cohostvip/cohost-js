import { CartSession, CartSessionItem, ResolvedCartContext, StartCartSessionInput, UpdatableCartSession } from '@cohostvip/cohost-types';
import { CohostEndpoint } from '../endpoint';

/**
 * The Authorize.Net Accept Hosted iframe success-callback payload.
 *
 * Stored verbatim on `cart.meta.transaction.raw.iframeResponse` for forensics
 * by the server. The server only **uses** `transactionData.transId` to fetch
 * the canonical transaction directly from Authorize.Net; everything else here
 * is treated as a hint and never trusted as the source of truth.
 */
export type AuthNetIframeResponse = {
    resultCode: string;
    messageCode: string;
    transactionData: {
        accountType?: string;
        accountNumber?: string;
        transId: string;
        responseCode: string;
        authorization?: string;
        totalAmount?: string;
        orderInvoiceNumber?: string;
        dateTime?: string;
    };
};

/**
 * Inline transaction details submitted alongside `place-order`.
 *
 * The server fetches the transaction independently from the gateway and
 * verifies status, amount, and currency before persisting it.
 */
export type InlineTransactionInput = {
    provider: 'authnet';
    /** The provider transaction id (e.g. from the iframe response). */
    transId: string;
    /** Optional verbatim iframe payload for forensics. */
    iframeResponse?: AuthNetIframeResponse;
};

/** Body accepted by `POST /cart/sessions/:id/place-order`. */
export type PlaceOrderInput = {
    /** @deprecated The server no longer reads this field on `place-order`; it is ignored. */
    skipPaymentValidationToken?: string;
    transaction?: InlineTransactionInput;
};

/** Response from `POST /cart/sessions/:id/place-order`. */
export type PlaceOrderResult = {
    result: 'ok' | string;
    redirUri: string;
    id: string;
    uid: string;
    accessToken?: string;
};

/**
 * A ready-to-use Authorize.Net `transactionRequest` payload, returned on the
 * payment intent for Auth.Net carts.
 *
 * Merge `transactionRequest` into your `getHostedPaymentPageRequest` (Accept
 * Hosted iframe) or `createTransactionRequest` (direct API) so the resulting
 * transaction lands fully populated (billing, line items, tax/shipping, order
 * invoice). Built fresh per request and not persisted on the cart — fetch it via
 * `getPaymentIntent` (or force a refetch in the React `PaymentElementProvider`).
 */
export type AuthNetPaymentRequest = {
    transactionRequest: {
        transactionType: 'authCaptureTransaction';
        amount: string;
        currencyCode: string;
        customer?: { email?: string; id?: string };
        billTo?: {
            firstName?: string;
            lastName?: string;
            address?: string;
            city?: string;
            state?: string;
            zip?: string;
            country?: string;
            phoneNumber?: string;
        };
        lineItems?: {
            lineItem: Array<{
                itemId: string;
                name: string;
                description?: string;
                quantity: number;
                unitPrice: string;
                taxable: boolean;
            }>;
        };
        tax?: { amount: string; name: string };
        shipping?: { amount: string; name: string };
        order?: { invoiceNumber: string; description?: string };
    };
};

/** Response from `POST /cart/sessions/:id/payment/payment-intent`. */
export type PaymentIntentResponse = {
    paymentIntentId: string;
    client_secret?: string;
    provider?: string;
    publicClientKey?: string;
    apiLoginId?: string;
    amount?: number;
    currency?: string;
    /** (Authorize.Net) Ready-to-use request payload for the Accept Hosted iframe. */
    paymentRequest?: AuthNetPaymentRequest;
};

/**
 * Body accepted by `POST /cart/sessions`. Extends the shared `StartCartSessionInput`
 * with the channel fields the server reads from `sessionContext`.
 */
export type StartSessionInput = Omit<StartCartSessionInput, 'sessionContext'> & {
    sessionContext?: NonNullable<StartCartSessionInput['sessionContext']> & {
        /** Sales channel the cart is started for. */
        channelId?: string;
        /** Which of the channel's listings of the event. */
        channelListingId?: string;
        ipAddresses?: string[];
    };
};

/** Response of `GET /cart/order-context/:contextId`. */
export type OrderContext = {
    contextId: string;
    resolvedContext: ResolvedCartContext;
    /** Cost components (fees, taxes, delivery) that apply to the context. */
    costComponents: Array<Record<string, unknown>>;
    /** Component lists of offerings with their own targeted adjustments, keyed by offering id. */
    offeringCostComponents?: Record<string, Array<Record<string, unknown>>>;
    companyId: string;
    organizerId: string;
    items: CartSessionItem[];
};

/**
 * Provides methods to interact with cart sessions in the Cohost API.
 *
 * Usage:
 * ```ts
 * const client = new CohostClient({ token: 'your-token' });
 * const session = await client.cart.start({ contextId: 'evt_abc123' });
 * ```
 */
export class SessionsAPI extends CohostEndpoint {

    /**
     * Start a new cart session.
     *
     * @param input - Data to start the session
     * @returns {CartSession} The latest cart session
     * 
     * @throws Will throw an error if the request fails
     */
    async start(input: StartSessionInput) {
        return this.request<CartSession>('/cart/sessions', {
            method: 'POST',
            data: input,
        });
    }

    /**
     * Get a cart session by its ID.
     *
     * @param id - The unique session ID
     * @returns {CartSession} The latest cart session
     * 
     * @throws Will throw an error if the session is not found or request fails
     */
    async get(id: string) {
        return this.request<CartSession>(`/cart/sessions/${id}`);
    }

    /**
     * Update a cart session.
     *
     * @param id - The ID of the session to update
     * @param input - Data to update the session
     * @returns {CartSession} The latest cart session
     * 
     * @throws Will throw an error if the update fails
     */
    async update(id: string, input: Partial<UpdatableCartSession>) {
        return this.request<CartSession>(`/cart/sessions/${id}`, {
            method: 'PATCH',
            data: input,
        });
    }

    /**
     * Cancel (soft delete) a cart session.
     *
     * @param id - The ID of the session to cancel
     * @returns Nothing if successful
     * 
     * @throws Will throw an error if the cancel operation fails
     */
    async cancel(id: string) {
        return this.request<void>(`/cart/sessions/${id}`, {
            method: 'DELETE',
        });
    }

    /**
     * Update an item in the cart session.
     *
     * @param sessionId - The ID of the session
     * @param props - Properties to update
     * @returns {CartSession} The latest cart session
     * 
     * @throws Will throw an error if the update fails
     */
    async updateItem(sessionId: string, props: {
        itemId: string;
        quantity: number;
        options?: {
            [key: string]: any;
        };
    }) {
        return this.request<CartSession>(`/cart/sessions/${sessionId}/item`, {
            method: 'POST',
            data: props,
        });
    }

    /**
     * Pre-validate the cart session for payment and checkout.
     *
     * @param sessionId - The ID of the cart session
     * @param data - Data required for validation
     * @returns {CartSession} The validated cart session
     *
     * @throws Will throw an error if validation fails
     */
    async preValidate(sessionId: string, data: any) {
        return this.request<CartSession>(`/cart/sessions/${sessionId}/payment/pre-validate`, {
            method: 'POST',
            data: data,
        });
    }

    /**
     * Get or create the payment intent for a cart session.
     *
     * @param sessionId - The ID of the cart session
     * @returns Payment intent details including provider-specific credentials
     *
     * @throws Will throw an error if the request fails
     */
    async getPaymentIntent(sessionId: string) {
        return this.request<PaymentIntentResponse>(`/cart/sessions/${sessionId}/payment/payment-intent`, {
            method: 'POST',
        });
    }



    /**
     * Prepare the cart session for payment.
     *
     * @param sessionId - The ID of the cart session
     * @param data - Data required for payment preparation
     * @returns {CartSession} The prepared cart session
     * 
     * @throws Will throw an error if preparation fails
     */
    async processPayment(sessionId: string, data: unknown) {
        return this.request<CartSession>(`/cart/sessions/${sessionId}/payment/process`, {
            method: 'POST',
            data: data,
        });
    }

    /**
     * Close the cart session and place the order.
     *
     * For paid carts using the Auth.Net Accept Hosted iframe, pass
     * `{ transaction: { provider: 'authnet', transId, iframeResponse } }`
     * — the server will fetch the transaction directly from Authorize.Net
     * to verify it before creating the order.
     *
     * @param sessionId - The ID of the session
     * @param input - Optional place-order input (skip-token, inline transaction)
     * @returns {PlaceOrderResult} Order placement result with redirect uri
     *
     * @throws Will throw an error if the order placement fails
     */
    async placeOrder(sessionId: string, input: PlaceOrderInput = {}) {
        return this.request<PlaceOrderResult>(`/cart/sessions/${sessionId}/place-order`, {
            method: 'POST',
            data: input,
        });
    }

    /**
     * Remove an item from the cart session.
     * The same as setting the quantity to 0.
     * 
     * @param sessionId - The ID of the cart session
     * @param itemId - The ID of the item to remove
     * @returns {CartSession} The latest cart session
     */
    async deleteItem(sessionId: string, itemId: string) {
        return this.updateItem(sessionId, {
            itemId,
            quantity: 0,
        });
    }





    /**
     * Join a table commitment within an active cart session.
     *
     * @param id - The ID of the cart session
     * @param tableCommitmentId - The table commitment ID to join
     * @returns {CartSession} Updated cart session with joined table
     * 
     * @throws Will throw an error if the join operation fails
     */
    async joinTableCommitment(id: string, tableCommitmentId: string): Promise<CartSession> {
        return this.request<CartSession>(`/cart/sessions/${id}/join-table`, {
            method: 'POST',
            data: {
                tableCommitmentId,
            }
        });
    }


    /**
     * Apply a coupon code to the cart session.
     *
     * @param id - The ID of the cart session
     * @param code - The coupon code to apply
     * @returns {CartSession} Updated cart session with applied coupon
     * 
     * @throws Will throw an error if the coupon application fails
     */
    async applyCoupon(id: string, code: string): Promise<CartSession> {
        return this.request<CartSession>(`/cart/sessions/${id}/coupons`, {
            method: 'POST',
            data: {
                code
            }
        });
    }

    /**
     * Remove an applied coupon from the cart session.
     *
     * @param id - The ID of the cart session
     * @param couponId - The ID of the applied coupon to remove
     * @returns {CartSession} Updated cart session
     *
     * @throws Will throw an error if the coupon id is invalid or the request fails
     */
    async deleteCoupon(id: string, couponId: string): Promise<CartSession> {
        return this.request<CartSession>(`/cart/sessions/${id}/coupons/${couponId}`, {
            method: 'DELETE'
        });
    }

    /**
     * Resolve the buying context (event, offerings and cost components) for an event.
     * Requires an authenticated company token.
     *
     * @param contextId - The context id, e.g. `evt_abc123`
     * @param mode - `slim` (default) or `full` level of detail
     */
    async getOrderContext(contextId: string, mode?: 'slim' | 'full'): Promise<OrderContext> {
        return this.request<OrderContext>(`/cart/order-context/${contextId}`, mode ? { query: { mode } } : undefined);
    }
}
