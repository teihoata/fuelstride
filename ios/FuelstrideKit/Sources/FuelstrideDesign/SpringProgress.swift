import Foundation

extension GeneratedTokens.SpringToken {
    /// The normalised 0...1 position of a unit step response at `time` seconds.
    ///
    /// Uses the damped spring defined by `dampingRatio` and `stiffness` from
    /// `docs/DESIGN_LANGUAGE.md` §6. Values are clamped to 0...1 so views using it settle at 1.
    public func progress(at time: Double) -> Double {
        guard time > 0, stiffness > 0 else { return time > 0 ? 1 : 0 }
        let omega = stiffness.squareRoot()
        let zeta = dampingRatio
        let value: Double
        if abs(zeta - 1) < 0.0001 {
            value = 1 - exp(-omega * time) * (1 + omega * time)
        } else if zeta < 1 {
            let root = (1 - zeta * zeta).squareRoot()
            let omegaD = omega * root
            let envelope = exp(-zeta * omega * time)
            let term = cos(omegaD * time) + (zeta / root) * sin(omegaD * time)
            value = 1 - envelope * term
        } else {
            let root = (zeta * zeta - 1).squareRoot()
            let rateOne = -omega * (zeta - root)
            let rateTwo = -omega * (zeta + root)
            let denominator = rateTwo - rateOne
            value = 1 - (rateTwo * exp(rateOne * time) - rateOne * exp(rateTwo * time)) / denominator
        }
        return min(max(value, 0), 1)
    }
}
