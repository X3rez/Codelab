export class InsufficientFundsError extends Error {
  constructor(missing) {
    super('Not enough money in the account');
    this.name = 'InsufficientFundsError';
    this.missing = missing;
  }
}

export class Account {
  // Private: only this class can read or change it.
  #balance = 0;

  constructor(owner) {
    this.owner = owner;
  }

  get balance() {
    return this.#balance;
  }

  deposit(amount) {
    if (amount <= 0) throw new RangeError('Deposit a positive amount');
    this.#balance += amount;
    return this;
  }

  withdraw(amount) {
    if (amount > this.#balance)
      throw new InsufficientFundsError(amount - this.#balance);
    this.#balance -= amount;
    return this;
  }

  toString() {
    return `${this.owner}: ${this.#balance.toFixed(2)}`;
  }
}
