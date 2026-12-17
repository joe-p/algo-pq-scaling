package main

import (
	"math"
	"testing"

	"github.com/algorand/go-algorand/crypto"
	"github.com/algorand/go-algorand/data/basics"
	"github.com/algorand/go-algorand/data/bookkeeping"
	"github.com/algorand/go-algorand/data/transactions"
	"github.com/algorand/go-algorand/protocol"
	"github.com/algorand/msgp/msgp"
)

func TestGetAuthKindAndNumSigs(t *testing.T) {
	sig := filledSignature(1)
	var pk crypto.PublicKey
	pk[0] = 2

	msig := transactions.MultisigSig{
		Version:   1,
		Threshold: 2,
		Subsigs: []transactions.MultisigSubsig{
			{Key: pk, Sig: sig},
			{Key: pk},
			{Key: pk, Sig: sig},
		},
	}

	hybridSig, err := makeHybridSignature(msig, ed25519Scheme, true, 1)
	if err != nil {
		t.Fatalf("makeHybridSignature failed: %v", err)
	}

	pqSig := transactions.SaltedKeySig{
		Scheme:    dummyPQScheme,
		Salt:      1,
		PublicKey: filledBytes(32, 1),
		Signature: filledBytes(64, 1),
	}

	cases := []struct {
		name     string
		stxn     transactions.SignedTxn
		wantKind authKind
		wantSigs int
	}{
		{
			name:     "none",
			stxn:     transactions.SignedTxn{},
			wantKind: authNone,
			wantSigs: 0,
		},
		{
			name:     "single-ed25519",
			stxn:     transactions.SignedTxn{Sig: sig},
			wantKind: authSingle,
			wantSigs: 1,
		},
		{
			name:     "single-pqsig",
			stxn:     transactions.SignedTxn{SKsig: pqSig},
			wantKind: authSingle,
			wantSigs: 1,
		},
		{
			name:     "msig",
			stxn:     transactions.SignedTxn{Msig: msig},
			wantKind: authMsig,
			wantSigs: 2,
		},
		{
			name:     "hybrid",
			stxn:     transactions.SignedTxn{SKsig: hybridSig},
			wantKind: authSingle,
			wantSigs: 2,
		},
		{
			name:     "lsig-contract",
			stxn:     transactions.SignedTxn{Lsig: transactions.LogicSig{Logic: []byte{1, 2, 3}}},
			wantKind: authNone,
			wantSigs: 0,
		},
		{
			name:     "lsig-single",
			stxn:     transactions.SignedTxn{Lsig: transactions.LogicSig{Logic: []byte{1}, Sig: sig}},
			wantKind: authLsigSingle,
			wantSigs: 1,
		},
		{
			name:     "lsig-pqsig",
			stxn:     transactions.SignedTxn{Lsig: transactions.LogicSig{Logic: []byte{1}, SKsig: pqSig}},
			wantKind: authLsigSingle,
			wantSigs: 1,
		},
		{
			name:     "lsig-msig",
			stxn:     transactions.SignedTxn{Lsig: transactions.LogicSig{Logic: []byte{1}, Msig: msig}},
			wantKind: authLsigMsig,
			wantSigs: 2,
		},
		{
			name:     "lsig-lmsig",
			stxn:     transactions.SignedTxn{Lsig: transactions.LogicSig{Logic: []byte{1}, LMsig: msig}},
			wantKind: authLsigLmsig,
			wantSigs: 2,
		},
		{
			name:     "lsig-hybrid",
			stxn:     transactions.SignedTxn{Lsig: transactions.LogicSig{Logic: []byte{1}, SKsig: hybridSig}},
			wantKind: authLsigSingle,
			wantSigs: 2,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := getAuthKind(&tc.stxn); got != tc.wantKind {
				t.Fatalf("getAuthKind() = %v, want %v", got, tc.wantKind)
			}
			if got := getNumSigs(&tc.stxn); got != tc.wantSigs {
				t.Fatalf("getNumSigs() = %d, want %d", got, tc.wantSigs)
			}
		})
	}
}

func checkHybridSignature(
	t *testing.T,
	sig transactions.SaltedKeySig,
	s scheme,
	includePK bool,
	wantSalt basics.AddressSalt,
	wantMembers int,
	wantSigners []int,
) {
	t.Helper()
	if sig.Scheme != protocol.SigSchemeHybrid {
		t.Fatalf("hybrid scheme = %q, want %q", sig.Scheme, protocol.SigSchemeHybrid)
	}
	if sig.Salt != wantSalt {
		t.Fatalf("hybrid salt = %d, want %d", sig.Salt, wantSalt)
	}
	policy, err := transactions.DecodeHybridPolicy(sig.PublicKey)
	if err != nil {
		t.Fatalf("DecodeHybridPolicy failed: %v", err)
	}
	if policy.Version != transactions.HybridVersion || len(policy.Members) != wantMembers {
		t.Fatalf("policy = %+v, want version %d with %d members", policy, transactions.HybridVersion, wantMembers)
	}
	slots, err := transactions.DecodeHybridProof(sig.Signature, len(policy.Members))
	if err != nil {
		t.Fatalf("DecodeHybridProof failed: %v", err)
	}
	for i, slot := range slots {
		wantSigned := false
		for _, idx := range wantSigners {
			if idx == i {
				wantSigned = true
				break
			}
		}
		if slot.Blank() == wantSigned {
			t.Fatalf("slot %d blank = %v, want signed = %v", i, slot.Blank(), wantSigned)
		}
		if !wantSigned {
			continue
		}
		if slot.Scheme != schemeProtocolTag(s) {
			t.Fatalf("slot %d scheme = %q, want %q", i, slot.Scheme, schemeProtocolTag(s))
		}
		if slot.Salt != wantSalt {
			t.Fatalf("slot %d salt = %d, want %d", i, slot.Salt, wantSalt)
		}
		if len(slot.Signature) != s.sigSize {
			t.Fatalf("slot %d sig len = %d, want %d", i, len(slot.Signature), s.sigSize)
		}
		wantPKLen := 0
		if includePK {
			wantPKLen = s.pkSize
			if wantPKLen == 0 {
				wantPKLen = ed25519PKSize
			}
		}
		if len(slot.PublicKey) != wantPKLen {
			t.Fatalf("slot %d pk len = %d, want %d", i, len(slot.PublicKey), wantPKLen)
		}
	}
}

func TestReencodeBlockHybridMultisigs(t *testing.T) {
	sig := filledSignature(7)
	var pk1, pk2 crypto.PublicKey
	pk1[0] = 1
	pk2[0] = 2

	msig := transactions.MultisigSig{
		Version:   1,
		Threshold: 1,
		Subsigs: []transactions.MultisigSubsig{
			{Key: pk1, Sig: sig},
			{Key: pk2},
		},
	}

	var sender basics.Address
	sender[0] = 9

	logic := []byte{0x06, 0x81, 0x01}
	block := bookkeeping.Block{
		BlockHeader: bookkeeping.BlockHeader{
			Round: 100,
		},
		Payset: transactions.Payset{
			{
				SignedTxnWithAD: transactions.SignedTxnWithAD{
					SignedTxn: transactions.SignedTxn{
						Msig: msig,
						Txn: transactions.Transaction{
							Type: protocol.PaymentTx,
							Header: transactions.Header{
								Sender: sender,
							},
						},
					},
				},
			},
			{
				SignedTxnWithAD: transactions.SignedTxnWithAD{
					SignedTxn: transactions.SignedTxn{
						Lsig: transactions.LogicSig{
							Logic: logic,
							Msig:  msig,
						},
						Txn: transactions.Transaction{
							Type: protocol.PaymentTx,
							Header: transactions.Header{
								Sender: sender,
							},
						},
					},
				},
			},
			{
				SignedTxnWithAD: transactions.SignedTxnWithAD{
					SignedTxn: transactions.SignedTxn{
						Lsig: transactions.LogicSig{
							Logic: logic,
							LMsig: msig,
						},
						Txn: transactions.Transaction{
							Type: protocol.PaymentTx,
							Header: transactions.Header{
								Sender: sender,
							},
						},
					},
				},
			},
		},
	}

	s := scheme{name: "FALCON-512", primitive: "Lattice", sigSize: 666, pkSize: 897, nistLevel: 1, quantumResistant: true}
	withPK := transactions.SaltedKeySig{
		Scheme:    dummyPQScheme,
		Salt:      1,
		PublicKey: filledBytes(s.pkSize, 1),
		Signature: filledBytes(s.sigSize, 1),
	}
	withoutPK := transactions.SaltedKeySig{
		Scheme:    dummyPQScheme,
		Signature: filledBytes(s.sigSize, 1),
	}

	encoded, err := reencodeBlock(&block, s, false, true, withPK)
	if err != nil {
		t.Fatalf("reencodeBlock(with PK) failed: %v", err)
	}
	rem, err := msgp.Skip(encoded)
	if err != nil {
		t.Fatalf("reencoded block is not valid msgpack: %v", err)
	}
	if len(rem) != 0 {
		t.Fatalf("expected 0 trailing bytes, got %d", len(rem))
	}

	var decoded bookkeeping.Block
	if err := protocol.Decode(encoded, &decoded); err != nil {
		t.Fatalf("decode reencoded block: %v", err)
	}
	if len(decoded.Payset) != len(block.Payset) {
		t.Fatalf("payset len = %d, want %d", len(decoded.Payset), len(block.Payset))
	}

	direct := decoded.Payset[0].SignedTxn
	if !direct.Msig.Blank() {
		t.Fatalf("direct msig was not removed")
	}
	checkHybridSignature(t, direct.SKsig, s, true, 1, 2, []int{0})

	for i, kind := range []string{"lsig.msig", "lsig.lmsig"} {
		del := decoded.Payset[i+1].SignedTxn
		if !del.Lsig.Msig.Blank() || !del.Lsig.LMsig.Blank() {
			t.Fatalf("%s was not removed", kind)
		}
		if string(del.Lsig.Logic) != string(logic) {
			t.Fatalf("%s logic changed", kind)
		}
		checkHybridSignature(t, del.Lsig.SKsig, s, true, 1, 2, []int{0})
	}

	encodedWithoutPK, err := reencodeBlock(&block, s, false, false, withoutPK)
	if err != nil {
		t.Fatalf("reencodeBlock(without PK) failed: %v", err)
	}
	if len(encodedWithoutPK) >= len(encoded) {
		t.Fatalf("without-PK block len = %d, want less than with-PK len %d", len(encodedWithoutPK), len(encoded))
	}
	var decodedWithoutPK bookkeeping.Block
	if err := protocol.Decode(encodedWithoutPK, &decodedWithoutPK); err != nil {
		t.Fatalf("decode without-PK block: %v", err)
	}
	checkHybridSignature(t, decodedWithoutPK.Payset[0].SignedTxn.SKsig, s, false, 0, 2, []int{0})
}

func TestStatsAndFormatting(t *testing.T) {
	st := getStats([]float64{10, 20, 30, 40})
	if st.mean != 25 || st.median != 20 || st.min != 10 || st.max != 40 || st.p75 != 30 {
		t.Fatalf("unexpected stats: %+v", st)
	}
	wantStd := math.Sqrt(125)
	if math.Abs(st.stdDev-wantStd) > 1e-9 {
		t.Fatalf("stdDev = %v, want %v", st.stdDev, wantStd)
	}

	if got := formatIntWithCommas(23896); got != "23,896" {
		t.Fatalf("formatIntWithCommas(23896) = %q", got)
	}
	if got := formatIntWithCommas(1000); got != "1,000" {
		t.Fatalf("formatIntWithCommas(1000) = %q", got)
	}
	if got := formatIntWithCommas(999); got != "999" {
		t.Fatalf("formatIntWithCommas(999) = %q", got)
	}
}
