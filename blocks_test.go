package main

import (
	"bytes"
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

func TestPatchBlockMultisigs(t *testing.T) {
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
							Logic: []byte{0x06, 0x81, 0x01},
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
	dummyPQSig := transactions.SaltedKeySig{
		Scheme:    dummyPQScheme,
		Salt:      1,
		PublicKey: filledBytes(s.pkSize, 1),
		Signature: filledBytes(s.sigSize, 1),
	}
	pqPK := filledBytes(s.pkSize, 1)
	pqSig := filledBytes(s.sigSize, 1)

	encoded, err := reencodeBlock(&block, s, false, dummyPQSig, pqPK, pqSig)
	if err != nil {
		t.Fatalf("reencodeBlock failed: %v", err)
	}

	// Verify encoded bytes are valid msgpack and match expected PQ msig sizes.
	rem, err := msgp.Skip(encoded)
	if err != nil {
		t.Fatalf("patched block is not valid msgpack: %v", err)
	}
	if len(rem) != 0 {
		t.Fatalf("expected 0 trailing bytes, got %d", len(rem))
	}

	origLen := len(protocol.Encode(&block))
	origMsigLen := len(protocol.Encode(&msig))
	pqMsigLen := len(encodePQMultisig(msig, pqPK, pqSig))
	wantLen := origLen + 2*(pqMsigLen-origMsigLen)
	if len(encoded) != wantLen {
		t.Fatalf("patched block length = %d, want %d", len(encoded), wantLen)
	}

	// Ensure canonical encodePQMultisig matches go-algorand's MultisigSig encoding
	// when pk and sig are Ed25519-sized.
	ed25519Msig := transactions.MultisigSig{
		Version:   1,
		Threshold: 1,
		Subsigs: []transactions.MultisigSubsig{
			{Key: crypto.PublicKey(filledBytes(32, 1)), Sig: dummyEd25519Sig},
			{Key: crypto.PublicKey(filledBytes(32, 1))},
		},
	}
	wantCanon := protocol.Encode(&ed25519Msig)
	gotCanon := encodePQMultisig(ed25519Msig, filledBytes(32, 1), filledBytes(64, 1))
	if !bytes.Equal(gotCanon, wantCanon) {
		t.Fatalf("encodePQMultisig mismatch with go-algorand canonical encoding:\ngot:  %x\nwant: %x", gotCanon, wantCanon)
	}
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
