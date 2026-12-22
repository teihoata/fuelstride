package nz.fuelstride.app.navigation

import androidx.annotation.StringRes
import nz.fuelstride.app.R
import nz.fuelstride.design.Energy
import nz.fuelstride.design.TabGlyph

/**
 * The five tabs of the app shell, in display order. A tab that [ownsTopBar] draws its own bar over
 * a full-bleed hero, so the shell draws none.
 */
enum class TopLevelDestination(
    val route: String,
    @param:StringRes val labelRes: Int,
    val glyph: TabGlyph,
    val energy: Energy,
    val ownsTopBar: Boolean = false
) {
    Today("today", R.string.tab_today, TabGlyph.Today, Energy.Stride, ownsTopBar = true),
    Train("train", R.string.tab_train, TabGlyph.Train, Energy.Stride),
    Fuel("fuel", R.string.tab_fuel, TabGlyph.Fuel, Energy.Fuel),
    Shop("shop", R.string.tab_shop, TabGlyph.Shop, Energy.Fuel),
    Coach("coach", R.string.tab_coach, TabGlyph.Coach, Energy.Dusk)
}
