use ec::{ECPoint, EllipticCurve, modpow, point};

fn main() {
    let curve = EllipticCurve {
        a: 497,
        b: 1768,
        p: 9739,
    };
    _efficient_echange(&curve);
}

fn _efficient_echange(curve: &EllipticCurve) {
    let alice_x = 4726;
    let alice_y_sqrt = curve.compute_y2(alice_x);
    let b = 6534;
    let e = (curve.p + 1).div_euclid(4).try_into().unwrap();
    let pub_a = point!(
        alice_x,
        modpow(alice_y_sqrt as usize, e, curve.p as usize) as i64
    );
    let secret = curve.double_and_add(b, &pub_a);
    println!("crypto{{THIS_MUST_BE_SHA1SUM:{:?}}}", secret.x);
}

fn _curves_and_logs(curve: &EllipticCurve) {
    // let g = point!(1804, 5368);
    let b = 1829;
    let pub_a = point!(815, 3190);
    let secret = curve.double_and_add(b, &pub_a);
    println!("crypto{{THIS_MUST_BE_SHA1SUM:{:?}}}", secret.x);
}

fn _scalar_multiplication(curve: &EllipticCurve) {
    let d = 7863;
    let p = ECPoint { x: 2339, y: 2213 };
    let result = curve.double_and_add(d, &p);

    println!("crypto{{{},{}}}", result.x, result.y);
}

fn _point_addition(curve: &EllipticCurve) {
    let p = ECPoint { x: 493, y: 5564 };
    let q = ECPoint { x: 1539, y: 4742 };
    let r = ECPoint { x: 4403, y: 5202 };

    let res1 = curve.add_ecpoints(&p, &p);
    let res2 = curve.add_ecpoints(&res1, &q);
    let result = curve.add_ecpoints(&res2, &r);

    println!("crypto{{{},{}}}", result.x, result.y);
}
