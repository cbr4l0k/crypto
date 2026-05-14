use check_sum_research::{PartialSum, Verifier, Zmod, boolean_hypercube_sum};

fn main() {
    let field = Zmod::new(17);
    let g = |point: &[u64]| {
        let (x1, x2) = (point[0], point[1]);
        field.add(
            x1,
            field.add(field.mul(2, x2), field.mul(3, field.mul(x1, x2))),
        )
    };
    let claim = boolean_hypercube_sum(&g, &field, 2);
    let mut verifier = Verifier::new(field.clone(), claim);

    println!("Initial claim: H = {claim}");
    for challenge in [4, 6] {
        let sum = PartialSum::new(&g, &field, verifier.challenges().to_vec(), 2);
        println!("{:?}", verifier.check_round(&sum, Some(challenge)));
    }
    println!("Final verification: {:?}", verifier.finalize(&g));
}
