// Chủ đề có sẵn ở thanh bên. Mỗi chủ đề có "brief" (tiếng Anh) để Gemini dựng cơ chế đúng hóa học,
// thay vì tự nghĩ lại từ đầu mỗi lần.

export const TOPIC_BRIEFS: Record<string, string> = {
  sn2: `Mechanism: bimolecular nucleophilic substitution (SN2), hydroxide + bromomethane -> methanol + bromide.
Use real molecules: "bromomethane", "hydroxide", "methanol", "bromide".
Steps: (1) reactants apart, nucleophile and substrate; (2) nucleophile approaches the carbon from the side OPPOSITE the leaving group (backside attack, 180 degrees), add an arrow shape showing the attack direction; (3) transition state: carbon is five-coordinate, partial bonds to both OH and Br, the three C-H bonds flatten into one plane (use glass or glow shapes around the carbon to suggest partial bonds, keep the molecules close together); (4) Br leaves, configuration inverts (Walden inversion, the "umbrella flip"); (5) products methanol and bromide.
Mention: single concerted step, rate = k[substrate][nucleophile], favoured by methyl/primary substrates, polar aprotic solvents, good leaving groups.`,

  carbonyl: `Mechanism: nucleophilic addition to a carbonyl, cyanide + acetaldehyde -> cyanohydrin (lactonitrile).
Use real molecules: "acetaldehyde", "cyanide", "lactonitrile" (2-hydroxypropanenitrile).
Steps: (1) the C=O carbon is sp2, planar, partially positive (delta+) because oxygen is more electronegative; (2) nucleophile attacks the carbon at about 107 degrees to the C=O axis (Burgi-Dunitz trajectory), from above the plane, add an arrow shape; (3) the C=O pi bond breaks, electrons move onto oxygen, giving a tetrahedral alkoxide intermediate (carbon changes from sp2 to sp3), show the intermediate with a glow shape on oxygen for the negative charge; (4) the alkoxide is protonated (a small sphere for H+ travelling to O) giving the cyanohydrin.
Mention: reversible; aldehydes are more reactive than ketones (less hindrance, more delta+).`,

  methane: `Concept: molecular geometry of methane (CH4).
Use real molecule: "methane". Mostly schematic shapes.
Steps: (1) a carbon atom in the ground state with four valence electrons (one large sphere, small electron spheres); (2) mixing one 2s and three 2p orbitals gives four equivalent sp3 hybrid orbitals (show four glass capsule lobes pointing to the corners of a tetrahedron); (3) each lobe overlaps with a hydrogen 1s orbital forming four sigma bonds; (4) the real methane molecule: tetrahedral, H-C-H angle about 109.5 degrees, because four electron pairs repel and spread as far apart as possible (VSEPR).
Mention: all four bonds are equal; the molecule is nonpolar.`,

  enzyme: `Concept: enzyme catalysis, sucrase (invertase) splitting sucrose into glucose and fructose, with induced fit.
Use real molecules: "sucrose", "alpha-D-glucopyranose", "beta-D-fructofuranose". The enzyme itself is a schematic shape: one large sphere with a notch (active site) made from a smaller darker sphere or box on one side.
Steps: (1) free enzyme and substrate; (2) substrate enters the active site (binding by weak interactions); (3) induced fit: the enzyme closes slightly around the substrate (shape pulses or shifts), enzyme-substrate complex; (4) the transition state is stabilised (glow), lowering the activation energy, water attacks the glycosidic bond; (5) products released, enzyme unchanged and ready for the next substrate.
Mention: enzymes lower activation energy without changing equilibrium; specificity; Km and Vmax only briefly.`,

  synapse: `Concept: chemical synaptic transmission with acetylcholine.
Use real molecule: "acetylcholine". Everything else schematic: presynaptic terminal (large rounded box or sphere on the left/top), postsynaptic membrane (long flat box on the opposite side with a gap = synaptic cleft between), synaptic vesicles (small spheres), calcium ions (small glow spheres), receptors (small boxes/cylinders on the postsynaptic membrane), sodium ions.
Steps: (1) action potential arrives at the presynaptic terminal; (2) voltage-gated Ca2+ channels open, Ca2+ enters; (3) vesicles fuse with the membrane and release acetylcholine into the cleft (exocytosis); (4) acetylcholine diffuses across the cleft and binds ionotropic receptors; (5) receptor channel opens, Na+ enters, the postsynaptic membrane depolarises; (6) transmitter is removed: acetylcholinesterase breaks it down and the terminal recycles choline.
Mention: the delay of about 0.5 ms; excitatory vs inhibitory synapses.`,

  agonist: `Concept: agonist versus antagonist at a receptor, using the beta-adrenergic receptor.
Use real molecules: "epinephrine" (agonist) and "propranolol" (antagonist). The receptor is schematic: a cluster of cylinders (helices) in a membrane (flat wide box) with a binding pocket in the middle, grey when inactive, green glow when active.
Steps: (1) empty receptor in the resting state; (2) the agonist (epinephrine) binds the pocket, matching its shape; (3) the receptor changes conformation and turns active (glow), signalling downstream (an arrow or small sphere travelling down); (4) after washing out, the receptor is inactive again, now propranolol arrives; (5) the antagonist binds the same pocket but does NOT activate the receptor (stays grey), and blocks the agonist from binding (epinephrine bounces away).
Mention: affinity vs efficacy; partial agonists and inverse agonists in one sentence; competitive antagonism is surmountable with higher agonist concentration.`,

  pcr: `Concept: polymerase chain reaction (PCR), one cycle. All schematic shapes, no PubChem molecules needed.
DNA is drawn as two strands: each strand a row of small spheres joined by thin cylinders (or a chain of capsules) in two colours (e.g. blue and orange), the pairing between strands as thin cylinders (rungs). Primers are short rows of spheres in green, Taq polymerase is a larger sphere, dNTPs small spheres.
Steps: (1) double-stranded template DNA with the target region; (2) denaturation at about 95 C: hydrogen bonds break, strands separate; (3) annealing at about 55-65 C: forward and reverse primers bind their complementary sequences; (4) extension at about 72 C: Taq polymerase extends from each primer 5' to 3' adding dNTPs; (5) after one cycle there are two double-stranded copies, and each cycle doubles the number of copies (about 2^n after n cycles).
Mention: why Taq is heat-stable (from Thermus aquaticus), role of Mg2+, typical 25-35 cycles.`,
};
