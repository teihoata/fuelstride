package nz.fuelstride.app.navigation

import androidx.annotation.StringRes
import androidx.compose.ui.graphics.vector.ImageVector
import nz.fuelstride.app.R
import nz.fuelstride.design.FuelstrideSymbols

/** The five tabs of the app shell, in display order. */
enum class TopLevelDestination(val route: String, @param:StringRes val labelRes: Int, val icon: ImageVector) {
    Today("today", R.string.tab_today, FuelstrideSymbols.TabToday),
    Train("train", R.string.tab_train, FuelstrideSymbols.TabTrain),
    Fuel("fuel", R.string.tab_fuel, FuelstrideSymbols.TabFuel),
    Shop("shop", R.string.tab_shop, FuelstrideSymbols.TabShop),
    Coach("coach", R.string.tab_coach, FuelstrideSymbols.TabCoach)
}
