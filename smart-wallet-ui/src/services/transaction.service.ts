/**
 * Compatibility facade over the repository layer (`core/repository`).
 */
import type { DepositRequest, ExpenseRequest, TransactionResponse, TransferRequest } from '../api/types';
import { getRepository, type TransactionPage, type TransactionPageQuery } from '../core/repository';

const repo = () => getRepository().transactions;

/** Initiate a transfer between wallets */
export const initiateTransfer = (request: TransferRequest): Promise<TransactionResponse> =>
  repo().initiateTransfer(request);

/** Register a personal expense for the logged-in user */
export const createExpense = (request: ExpenseRequest): Promise<TransactionResponse> => repo().createExpense(request);

/** Deposit funds into the logged-in user's wallet */
export const createDeposit = (request: DepositRequest): Promise<TransactionResponse> => repo().createDeposit(request);

/** Undo / Delete a transaction and reverse its impact on wallet balance */
export const undoTransaction = (transactionId: string | number): Promise<void> => repo().undo(transactionId);

/** Get the transaction history for the logged-in user */
export const getTransactionHistory = (): Promise<TransactionResponse[]> => repo().listAll();

/** Get one filtered page of the history, newest first */
export const getTransactionPage = (query?: TransactionPageQuery): Promise<TransactionPage> => repo().listPage(query);
