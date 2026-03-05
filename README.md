# QuadFund BTC — Quadratic Funding on Bitcoin L1

First Quadratic Funding protocol on Bitcoin L1. Community-driven public goods funding where small contributions from many people outweigh large contributions from few. Powered by OP_NET.

## Contract
`opt1sqpvt6xegw0f2s8e4lwwxp8zc8k3ja7l8ruzkuf5k`

## Features
- Create funding rounds with matching pools
- Register projects on Bitcoin L1
- Contribute BTC with quadratic weight (√contribution)
- Add matching funds to boost round pool
- Finalize rounds and distribute matching
- Claim matching proportional to quadratic votes

## Quadratic Formula
Match = (∑√ci)² / ∑(∑√cj)² × MatchingPool

## Stack
- Smart Contract: AssemblyScript → WASM · OP_NET Bitcoin L1
- Frontend: Vanilla HTML/CSS/JS · Single file
- Deploy: Vercel

## Live
https://bitcoin-quadfund.vercel.app
