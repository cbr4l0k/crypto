use std::fmt;

pub mod experiments;

#[derive(Clone, Debug)]
pub struct Zmod {
    p: u64,
}

impl Zmod {
    pub fn new(p: u64) -> Self {
        assert!(p > 1, "the modulus must be greater than one");
        Self { p }
    }

    pub fn modulus(&self) -> u64 {
        self.p
    }

    pub fn reduce(&self, x: u64) -> u64 {
        x % self.p
    }

    pub fn add(&self, a: u64, b: u64) -> u64 {
        ((a as u128 + b as u128) % self.p as u128) as u64
    }

    pub fn sub(&self, a: u64, b: u64) -> u64 {
        self.add(a, self.p - self.reduce(b))
    }

    pub fn mul(&self, a: u64, b: u64) -> u64 {
        ((a as u128 * b as u128) % self.p as u128) as u64
    }
}

#[derive(Debug, Clone, Copy)]
pub struct RoundResult {
    pub accepted: bool,
    pub computed: u64,
    pub claimed: u64,
}

pub struct Verifier {
    field: Zmod,
    current_claim: u64,
    challenges: Vec<u64>,
}

impl fmt::Debug for Verifier {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Verifier")
            .field("current_claim", &self.current_claim)
            .field("challenges", &self.challenges)
            .finish()
    }
}

impl Verifier {
    pub fn new(field: Zmod, claim: u64) -> Self {
        Self {
            current_claim: field.reduce(claim),
            field,
            challenges: Vec::new(),
        }
    }

    pub fn challenges(&self) -> &[u64] {
        &self.challenges
    }

    pub fn check_round<G>(&mut self, sum: &PartialSum<'_, G>, challenge: Option<u64>) -> RoundResult
    where
        G: Fn(&[u64]) -> u64,
    {
        let computed = self.field.add(sum.eval(0), sum.eval(1));
        let claimed = self.field.reduce(self.current_claim);
        let result = RoundResult {
            accepted: computed == claimed,
            computed,
            claimed,
        };
        let challenge = challenge.unwrap_or_else(|| self.sample_challenge());
        self.current_claim = sum.eval(challenge);
        self.challenges.push(challenge);
        result
    }

    pub fn accept_prover_evaluation(&mut self, challenge: u64, value: u64) {
        self.challenges.push(self.field.reduce(challenge));
        self.current_claim = self.field.reduce(value);
    }

    pub fn finalize<G>(&self, polynomial: &G) -> RoundResult
    where
        G: Fn(&[u64]) -> u64,
    {
        let computed = self.field.reduce(polynomial(&self.challenges));
        let claimed = self.field.reduce(self.current_claim);
        RoundResult {
            accepted: computed == claimed,
            computed,
            claimed,
        }
    }

    pub fn sample_challenge(&self) -> u64 {
        self.field.reduce(rand::random::<u64>())
    }
}

#[derive(Debug)]
pub struct PartialSum<'a, G>
where
    G: Fn(&[u64]) -> u64,
{
    polynomial: &'a G,
    field: &'a Zmod,
    fixed: Vec<u64>,
    total_vars: usize,
}

impl<'a, G> PartialSum<'a, G>
where
    G: Fn(&[u64]) -> u64,
{
    pub fn new(polynomial: &'a G, field: &'a Zmod, fixed: Vec<u64>, total_vars: usize) -> Self {
        assert!(fixed.len() < total_vars);
        Self {
            polynomial,
            field,
            fixed,
            total_vars,
        }
    }

    pub fn eval(&self, x: u64) -> u64 {
        let remaining = self.total_vars - self.fixed.len() - 1;
        let base_len = self.fixed.len() + 1;
        let mut point = self.fixed.clone();
        point.push(x);
        point.resize(base_len + remaining, 0);

        let mut total = 0;
        for mask in 0..(1usize << remaining) {
            for j in 0..remaining {
                point[base_len + j] = ((mask >> j) & 1) as u64;
            }
            total = self.field.add(total, (self.polynomial)(&point));
        }
        total
    }
}

pub fn boolean_hypercube_sum<G>(polynomial: &G, field: &Zmod, total_vars: usize) -> u64
where
    G: Fn(&[u64]) -> u64,
{
    let mut sum = 0;
    let mut point = vec![0; total_vars];
    for mask in 0..(1usize << total_vars) {
        for (i, coordinate) in point.iter_mut().enumerate() {
            *coordinate = ((mask >> i) & 1) as u64;
        }
        sum = field.add(sum, polynomial(&point));
    }
    sum
}
