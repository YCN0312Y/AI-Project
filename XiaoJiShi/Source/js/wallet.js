// One wallet for the street. Each stall stores its unfinished purchase alongside
// the balance so a reload cannot charge again or replenish used rings.
(function (root) {
  'use strict';
  const KEY = 'streetFair.save.v1';
  const START = 100;
  class Wallet {
    constructor(storage) {
      this.storage = storage;
      this.balance = START;
      this.stalls = {};
      try {
        const data = JSON.parse(storage.getItem(KEY));
        if (Number.isSafeInteger(data?.coins) && data.coins>=0) {
          this.balance = data.coins;
          this.stalls = data.stalls || {};
        }
      } catch { /* In private browsing the current session still works. */ }
    }
    save(stall, state) {
      this.stalls[stall] = state;
      try {
        this.storage.setItem(KEY,JSON.stringify({coins:this.balance,stalls:this.stalls}));
      } catch { /* Storage can also be unavailable for local files. */ }
    }
    buy(stall, price, state) {
      if (this.stalls[stall]) return false;
      return this.debit(stall,price,state);
    }
    refill(stall, price, state) {
      if (!this.stalls[stall]) return false;
      return this.debit(stall,price,state);
    }
    debit(stall, price, state) {
      if (!Number.isSafeInteger(price) || price<=0 || this.balance<price) return false;
      this.balance-=price;
      this.save(stall,state);
      return true;
    }
    award(stall, value, state) {
      if (!Number.isSafeInteger(value) || value<0 || !this.stalls[stall]) return false;
      this.balance+=value;
      this.save(stall,state);
      return true;
    }
  }
  const api={Wallet,KEY,START};
  if (typeof module!=='undefined') module.exports=api;
  else root.StreetFair=api;
})(globalThis);
