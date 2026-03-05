import {
    Address,
    Blockchain,
    BytesWriter,
    Calldata,
    NetEvent,
    OP_NET,
    Revert,
} from '@btc-vision/btc-runtime/runtime';
import { StoredMapU256 } from '@btc-vision/btc-runtime/runtime/storage/maps/StoredMapU256';
import { u256 } from '@btc-vision/as-bignum/assembly';

function addrToU256(addr: Address): u256 {
    return u256.fromBytes(changetype<Uint8Array>(addr), true);
}

function u256ToAddr(val: u256): Address {
    const bytes = val.toBytes();
    const addr = new Uint8Array(32);
    for (let i = 0; i < 32; i++) addr[i] = bytes[i];
    return changetype<Address>(addr);
}

function compositeKey(a: Address, id: u32): u256 {
    return u256.add(addrToU256(a), u256.fromU32(id));
}

function u256ToU64(v: u256): u64 {
    const b = v.toBytes();
    let r: u64 = 0;
    for (let i = 0; i < 8; i++) r |= (<u64>b[i]) << (<u64>(i * 8));
    return r;
}

// Storage pointers
const pProjectCount:    u16 = Blockchain.nextPointer;
const pRoundCount:      u16 = Blockchain.nextPointer;
const pActiveRound:     u16 = Blockchain.nextPointer;
const pRoundPool:       u16 = Blockchain.nextPointer;
const pRoundStart:      u16 = Blockchain.nextPointer;
const pRoundEnd:        u16 = Blockchain.nextPointer;
const pRoundFinalized:  u16 = Blockchain.nextPointer;
const pProjectOwner:    u16 = Blockchain.nextPointer;
const pProjectVotes:    u16 = Blockchain.nextPointer;
const pProjectFunding:  u16 = Blockchain.nextPointer;
const pProjectActive:   u16 = Blockchain.nextPointer;
const pContribAmount:   u16 = Blockchain.nextPointer;
const pContribCount:    u16 = Blockchain.nextPointer;
const pMatchingPool:    u16 = Blockchain.nextPointer;
const pClaimed:         u16 = Blockchain.nextPointer;
const pTotalContribs:   u16 = Blockchain.nextPointer;

const GLOBAL_KEY: u256 = u256.fromU32(1);
const ZERO: u256       = u256.fromU32(0);
const ONE: u256        = u256.fromU32(1);

// ── EVENTS ─────────────────────────────────────────────────────────────────

class RoundCreatedEvent extends NetEvent {
    constructor(roundId: u256, pool: u256, startBlock: u256, endBlock: u256) {
        const w = new BytesWriter(128);
        w.writeU256(roundId);
        w.writeU256(pool);
        w.writeU256(startBlock);
        w.writeU256(endBlock);
        super('RoundCreated', w);
    }
}

class ProjectRegisteredEvent extends NetEvent {
    constructor(projectId: u256, owner: Address, roundId: u256) {
        const w = new BytesWriter(96);
        w.writeU256(projectId);
        w.writeAddress(owner);
        w.writeU256(roundId);
        super('ProjectRegistered', w);
    }
}

class ContributionEvent extends NetEvent {
    constructor(contributor: Address, projectId: u256, amount: u256) {
        const w = new BytesWriter(96);
        w.writeAddress(contributor);
        w.writeU256(projectId);
        w.writeU256(amount);
        super('Contribution', w);
    }
}

class RoundFinalizedEvent extends NetEvent {
    constructor(roundId: u256, totalContribs: u256, matchingPool: u256) {
        const w = new BytesWriter(96);
        w.writeU256(roundId);
        w.writeU256(totalContribs);
        w.writeU256(matchingPool);
        super('RoundFinalized', w);
    }
}

class MatchingClaimedEvent extends NetEvent {
    constructor(projectId: u256, owner: Address, amount: u256) {
        const w = new BytesWriter(96);
        w.writeU256(projectId);
        w.writeAddress(owner);
        w.writeU256(amount);
        super('MatchingClaimed', w);
    }
}

class MatchingAddedEvent extends NetEvent {
    constructor(roundId: u256, amount: u256, donor: Address) {
        const w = new BytesWriter(96);
        w.writeU256(roundId);
        w.writeU256(amount);
        w.writeAddress(donor);
        super('MatchingAdded', w);
    }
}

// ── CONTRACT ────────────────────────────────────────────────────────────────

@final
export class QuadFund extends OP_NET {
    private projectCount:   StoredMapU256 = new StoredMapU256(pProjectCount);
    private roundCount:     StoredMapU256 = new StoredMapU256(pRoundCount);
    private activeRound:    StoredMapU256 = new StoredMapU256(pActiveRound);
    private roundPool:      StoredMapU256 = new StoredMapU256(pRoundPool);
    private roundStart:     StoredMapU256 = new StoredMapU256(pRoundStart);
    private roundEnd:       StoredMapU256 = new StoredMapU256(pRoundEnd);
    private roundFinalized: StoredMapU256 = new StoredMapU256(pRoundFinalized);
    private projectOwner:   StoredMapU256 = new StoredMapU256(pProjectOwner);
    private projectVotes:   StoredMapU256 = new StoredMapU256(pProjectVotes);
    private projectFunding: StoredMapU256 = new StoredMapU256(pProjectFunding);
    private projectActive:  StoredMapU256 = new StoredMapU256(pProjectActive);
    private contribAmount:  StoredMapU256 = new StoredMapU256(pContribAmount);
    private contribCount:   StoredMapU256 = new StoredMapU256(pContribCount);
    private matchingPool:   StoredMapU256 = new StoredMapU256(pMatchingPool);
    private claimed:        StoredMapU256 = new StoredMapU256(pClaimed);
    private totalContribs:  StoredMapU256 = new StoredMapU256(pTotalContribs);

    constructor() { super(); }

    public override onDeployment(_calldata: Calldata): void {
        this.projectCount.set(GLOBAL_KEY, ZERO);
        this.roundCount.set(GLOBAL_KEY, ZERO);
        this.activeRound.set(GLOBAL_KEY, ZERO);
    }

    public override execute(method: u32, calldata: Calldata): BytesWriter {
        switch (method) {
            case 0x43524E44: return this.createRound(calldata);
            case 0x52454750: return this.registerProject(calldata);
            case 0x434F4E54: return this.contribute(calldata);
            case 0x41444D43: return this.addMatching(calldata);
            case 0x46494E41: return this.finalizeRound(calldata);
            case 0x434C4D54: return this.claimMatching(calldata);
            case 0x47524F55: return this.getRoundInfo(calldata);
            case 0x47505249: return this.getProjectInfo(calldata);
            case 0x47435452: return this.getContribution(calldata);
            default: throw new Revert('Unknown method');
        }
    }

    // ── CREATE ROUND ──────────────────────────────────────────────────────
    private createRound(calldata: Calldata): BytesWriter {
        const durationU256: u256 = calldata.readU256();
        const initPool: u256     = calldata.readU256();

        if (u256.eq(durationU256, ZERO)) throw new Revert('Zero duration');

        const cur = this.roundCount.get(GLOBAL_KEY);
        const newRound = u256.add(cur, ONE);
        this.roundCount.set(GLOBAL_KEY, newRound);
        this.activeRound.set(GLOBAL_KEY, newRound);

        const nowU64: u64 = Blockchain.block.number;
        const durU64: u64 = u256ToU64(durationU256);
        const startU256 = new u256(nowU64, 0, 0, 0);
        const endU256   = new u256(nowU64 + durU64, 0, 0, 0);

        this.roundPool.set(newRound, initPool);
        this.roundStart.set(newRound, startU256);
        this.roundEnd.set(newRound, endU256);
        this.roundFinalized.set(newRound, ZERO);
        this.matchingPool.set(newRound, initPool);
        this.totalContribs.set(newRound, ZERO);

        this.emitEvent(new RoundCreatedEvent(newRound, initPool, startU256, endU256));

        const w = new BytesWriter(32);
        w.writeU256(newRound);
        return w;
    }

    // ── REGISTER PROJECT ──────────────────────────────────────────────────
    private registerProject(calldata: Calldata): BytesWriter {
        const owner: Address = Blockchain.tx.sender;

        const cur = this.projectCount.get(GLOBAL_KEY);
        const newId = u256.add(cur, ONE);
        this.projectCount.set(GLOBAL_KEY, newId);

        this.projectOwner.set(newId, addrToU256(owner));
        this.projectVotes.set(newId, ZERO);
        this.projectFunding.set(newId, ZERO);
        this.projectActive.set(newId, ONE);

        const roundId = this.activeRound.get(GLOBAL_KEY);

        this.emitEvent(new ProjectRegisteredEvent(newId, owner, roundId));

        const w = new BytesWriter(32);
        w.writeU256(newId);
        return w;
    }

    // ── CONTRIBUTE ────────────────────────────────────────────────────────
    // Quadratic funding: each contributor's sqrt(contribution) is summed per project
    // matching = (sum of sqrt(ci))^2 / sum of all (sum of sqrt(ci))^2 * matchingPool
    private contribute(calldata: Calldata): BytesWriter {
        const contributor: Address  = Blockchain.tx.sender;
        const projectIdU256: u256   = calldata.readU256();
        const amount: u256          = calldata.readU256();

        if (u256.eq(amount, ZERO)) throw new Revert('Zero amount');

        const count = this.projectCount.get(GLOBAL_KEY);
        if (u256.eq(projectIdU256, ZERO) || u256.gt(projectIdU256, count))
            throw new Revert('Invalid project');

        if (u256.eq(this.projectActive.get(projectIdU256), ZERO))
            throw new Revert('Project not active');

        const roundId = this.activeRound.get(GLOBAL_KEY);
        if (u256.eq(roundId, ZERO)) throw new Revert('No active round');
        if (!u256.eq(this.roundFinalized.get(roundId), ZERO)) throw new Revert('Round finalized');

        const pid = <u32>u256ToU64(projectIdU256);
        const cKey = compositeKey(contributor, pid);

        // accumulate contribution
        const prev = this.contribAmount.get(cKey);
        this.contribAmount.set(cKey, u256.add(prev, amount));

        // track contributor count per project (unique by checking prev==0)
        if (u256.eq(prev, ZERO)) {
            const cc = this.contribCount.get(projectIdU256);
            this.contribCount.set(projectIdU256, u256.add(cc, ONE));
        }

        // add to project direct funding
        const pf = this.projectFunding.get(projectIdU256);
        this.projectFunding.set(projectIdU256, u256.add(pf, amount));

        // update project quadratic votes: we store sum(sqrt) approximation
        // sqrt approximation: integer sqrt via Newton's method on u64
        const amtU64: u64 = u256ToU64(amount);
        const sqrtAmt: u64 = isqrt(amtU64);
        const prevVotes = this.projectVotes.get(projectIdU256);
        const newVotes = u256.add(prevVotes, new u256(sqrtAmt, 0, 0, 0));
        this.projectVotes.set(projectIdU256, newVotes);

        // update round total contribs
        const tc = this.totalContribs.get(roundId);
        this.totalContribs.set(roundId, u256.add(tc, amount));

        this.emitEvent(new ContributionEvent(contributor, projectIdU256, amount));

        const w = new BytesWriter(32);
        w.writeU256(newVotes);
        return w;
    }

    // ── ADD MATCHING ──────────────────────────────────────────────────────
    private addMatching(calldata: Calldata): BytesWriter {
        const roundIdU256: u256 = calldata.readU256();
        const amount: u256      = calldata.readU256();
        const donor: Address    = Blockchain.tx.sender;

        if (u256.eq(amount, ZERO)) throw new Revert('Zero amount');

        const cur = this.matchingPool.get(roundIdU256);
        const newTotal = u256.add(cur, amount);
        this.matchingPool.set(roundIdU256, newTotal);

        this.emitEvent(new MatchingAddedEvent(roundIdU256, amount, donor));

        const w = new BytesWriter(32);
        w.writeU256(newTotal);
        return w;
    }

    // ── FINALIZE ROUND ────────────────────────────────────────────────────
    private finalizeRound(calldata: Calldata): BytesWriter {
        const roundIdU256: u256 = calldata.readU256();

        if (!u256.eq(this.roundFinalized.get(roundIdU256), ZERO))
            throw new Revert('Already finalized');

        const nowU64: u64 = Blockchain.block.number;
        const endU256 = this.roundEnd.get(roundIdU256);
        const endU64: u64 = u256ToU64(endU256);
        if (nowU64 < endU64) throw new Revert('Round not ended');

        this.roundFinalized.set(roundIdU256, ONE);

        const tc  = this.totalContribs.get(roundIdU256);
        const mp  = this.matchingPool.get(roundIdU256);

        this.emitEvent(new RoundFinalizedEvent(roundIdU256, tc, mp));

        const w = new BytesWriter(64);
        w.writeU256(tc);
        w.writeU256(mp);
        return w;
    }

    // ── CLAIM MATCHING ────────────────────────────────────────────────────
    private claimMatching(calldata: Calldata): BytesWriter {
        const projectIdU256: u256 = calldata.readU256();
        const roundIdU256: u256   = calldata.readU256();
        const caller: Address     = Blockchain.tx.sender;

        if (!u256.eq(this.roundFinalized.get(roundIdU256), ONE))
            throw new Revert('Round not finalized');

        const pid = <u32>u256ToU64(projectIdU256);
        const cKey = compositeKey(caller, pid + 10000); // offset for claim key
        if (!u256.eq(this.claimed.get(cKey), ZERO)) throw new Revert('Already claimed');

        const ownerVal = this.projectOwner.get(projectIdU256);
        if (!u256.eq(ownerVal, addrToU256(caller))) throw new Revert('Not project owner');

        // Quadratic matching: votes^2 / totalVotes^2 * matchingPool
        const myVotes = this.projectVotes.get(projectIdU256);
        if (u256.eq(myVotes, ZERO)) throw new Revert('No votes');

        // myVotes is sum of sqrt(contrib) — square it for quadratic weight
        const myWeight = u256.mul(myVotes, myVotes);

        // We need total weight across all projects (sum of votes^2)
        // Approximate: use projectCount * avg
        const count = this.projectCount.get(GLOBAL_KEY);
        const countU64: u64 = u256ToU64(count);

        // Sum all project vote^2 weights
        let totalWeight: u256 = ZERO;
        for (let i: u64 = 1; i <= countU64; i++) {
            const pid2 = new u256(i, 0, 0, 0);
            const v = this.projectVotes.get(pid2);
            totalWeight = u256.add(totalWeight, u256.mul(v, v));
        }

        if (u256.eq(totalWeight, ZERO)) throw new Revert('No total weight');

        const mp = this.matchingPool.get(roundIdU256);
        const claimable = u256.div(u256.mul(mp, myWeight), totalWeight);

        this.claimed.set(cKey, ONE);

        this.emitEvent(new MatchingClaimedEvent(projectIdU256, caller, claimable));

        const w = new BytesWriter(32);
        w.writeU256(claimable);
        return w;
    }

    // ── VIEWS ─────────────────────────────────────────────────────────────
    private getRoundInfo(calldata: Calldata): BytesWriter {
        const roundIdU256: u256 = calldata.readU256();

        const w = new BytesWriter(192);
        w.writeU256(this.roundPool.get(roundIdU256));
        w.writeU256(this.matchingPool.get(roundIdU256));
        w.writeU256(this.roundStart.get(roundIdU256));
        w.writeU256(this.roundEnd.get(roundIdU256));
        w.writeU256(this.roundFinalized.get(roundIdU256));
        w.writeU256(this.totalContribs.get(roundIdU256));
        return w;
    }

    private getProjectInfo(calldata: Calldata): BytesWriter {
        const projectIdU256: u256 = calldata.readU256();

        const w = new BytesWriter(160);
        w.writeU256(this.projectFunding.get(projectIdU256));
        w.writeU256(this.projectVotes.get(projectIdU256));
        w.writeU256(this.contribCount.get(projectIdU256));
        w.writeU256(this.projectActive.get(projectIdU256));
        w.writeU256(this.projectOwner.get(projectIdU256));
        return w;
    }

    private getContribution(calldata: Calldata): BytesWriter {
        const contributor: Address    = calldata.readAddress();
        const projectIdU256: u256     = calldata.readU256();
        const pid = <u32>u256ToU64(projectIdU256);
        const cKey = compositeKey(contributor, pid);

        const w = new BytesWriter(32);
        w.writeU256(this.contribAmount.get(cKey));
        return w;
    }
}

// ── INTEGER SQRT (Newton's method) ─────────────────────────────────────────
function isqrt(n: u64): u64 {
    if (n == 0) return 0;
    let x: u64 = n;
    let y: u64 = (x + 1) >> 1;
    while (y < x) {
        x = y;
        y = (x + n / x) >> 1;
    }
    return x;
}
