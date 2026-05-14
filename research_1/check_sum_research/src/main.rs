#[derive(Clone, Debug)]
struct Zmod {
    p: u64,
}

impl Zmod {
    fn new(p: u64) -> Self {
        Zmod { p }
    }
    fn reduce(&self, x: u64) -> u64 {
        x.rem_euclid(self.p)
    }
    fn add(&self, a: u64, b: u64) -> u64 {
        (a as u128 + b as u128).rem_euclid(self.p as u128) as u64
    }
    fn mul(&self, a: u64, b: u64) -> u64 {
        (a as u128 * b as u128).rem_euclid(self.p as u128) as u64
    }
}

#[derive(Debug)]
#[allow(dead_code)]
struct RoundResult {
    accepted: bool,
    computed: u64,
    claimed: u64,
}

struct Verifier {
    field: Zmod,
    current_claim: u64,
    challenges: Vec<u64>,
}

impl std::fmt::Debug for Verifier {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Verifier   ")
            .field("current claim", &self.current_claim)
            .field("challenges", &self.challenges)
            .finish()
    }
}

#[allow(dead_code)]
impl Verifier {
    fn new(field: Zmod, h: u64) -> Self {
        Verifier {
            field,
            current_claim: h,
            challenges: Vec::new(),
        }
    }

    fn check_round<G>(
        &mut self,
        s: &PartialSum<'_, G>,
        challenge: Option<u64>, // To match the example from sec. 2.5
    ) -> RoundResult
    where
        G: Fn(&[u64]) -> u64,
    {
        let computed = self.field.add(s.eval(0), s.eval(1));
        let claimed = self.field.reduce(self.current_claim);
        let accepted = computed == claimed;

        let r = match challenge {
            Some(challenge) => challenge,
            _ => self.sample_challenge(),
        };
        self.current_claim = s.eval(r);
        self.challenges.push(r);

        RoundResult {
            accepted,
            computed,
            claimed,
        }
    }
    fn finalize<G>(&self, g: &G) -> RoundResult
    where
        G: Fn(&[u64]) -> u64,
    {
        let oracle_value = self.field.reduce(g(&self.challenges));
        let claimed = self.field.reduce(self.current_claim);
        RoundResult {
            accepted: oracle_value == self.field.reduce(self.current_claim),
            computed: oracle_value,
            claimed,
        }
    }
    fn sample_challenge(&self) -> u64 {
        self.field.reduce(rand::random::<u64>())
    }
}

#[derive(Debug)]
struct PartialSum<'a, G>
where
    G: Fn(&[u64]) -> u64,
{
    g: &'a G,
    field: &'a Zmod,
    fixed: Vec<u64>,
    total_vars: usize,
}

impl<'a, G> PartialSum<'a, G>
where
    G: Fn(&[u64]) -> u64,
{
    fn new(g: &'a G, field: &'a Zmod, fixed: Vec<u64>, total_vars: usize) -> Self {
        Self {
            g,
            field,
            fixed,
            total_vars,
        }
    }

    fn eval(&self, x: u64) -> u64 {
        let var_index = self.fixed.len();
        let remaining = self.total_vars - var_index - 1;
        let base_len = self.fixed.len() + 1;

        let mut point = self.fixed.clone();
        point.push(x);
        point.resize(base_len + remaining, 0);

        let mut total = 0u64;
        for mask in 0..(1usize << remaining) {
            for j in 0..remaining {
                point[base_len + j] = ((mask >> j) & 1) as u64;
            }
            total = self.field.add(total, (self.g)(&point));
        }
        total
    }
}

fn main() {
    let p = 17;
    let field = Zmod::new(p);

    let total_vars = 2usize;

    let g = |point: &[u64]| -> u64 {
        assert_eq!(point.len(), total_vars);
        let x1 = point[0];
        let x2 = point[1];

        let term2 = field.mul(2, x2);
        let term3 = field.mul(3, field.mul(x1, x2));

        field.add(x1, field.add(term2, term3))
    };

    let mut h = 0;

    // boolean hypercube
    for b1 in 0..=1 {
        for b2 in 0..=1 {
            h = field.add(h, g(&[b1, b2]))
        }
    }

    // Round 1
    println!("Initial claim:");
    println!("H = {}", h);
    let mut verifier = Verifier::new(field.clone(), h);
    println!("{:?}", &verifier);

    let s1 = PartialSum::new(&g, &field, vec![], total_vars);
    let r_1 = 4;
    let round1 = verifier.check_round(&s1, Some(r_1));
    println!("\nRound 1:");
    println!("{:?}", round1);
    println!("{:?}", &verifier);
    let s2 = PartialSum::new(&g, &field, vec![r_1], total_vars);
    let r_2 = 6;
    let round2 = verifier.check_round(&s2, Some(r_2));
    println!("\nRound 2:");
    println!("{:?}", round2);
    println!("{:?}", &verifier);

    println!("\nFinal Verification:");
    let roundf = verifier.finalize(&g);
    println!("{:?}", roundf);
}
