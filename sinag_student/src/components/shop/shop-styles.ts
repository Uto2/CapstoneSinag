import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  // Main shop artwork and the grid placed inside it.
  screen: { flex: 1, backgroundColor: '#FFC36F' },
  viewport: { flex: 1, marginBottom: 78, alignItems: 'center', justifyContent: 'center' },
  background: { backgroundColor: 'transparent', alignSelf: 'center' },
  artSlice: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  content: { position: 'absolute', left: '12%', right: '12%', backgroundColor: 'transparent' },
  shelf: { flex: 1, paddingHorizontal: 3, paddingTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },

  // Category tabs.
  tabsWrap: {
    position: 'absolute', left: '12%', width: '76%', padding: 4,
    backgroundColor: '#D98232', borderWidth: 2, borderTopColor: '#FFCA75',
    borderLeftColor: '#EEA14F', borderRightColor: '#A94D1E', borderBottomColor: '#873817',
    borderRadius: 13, shadowColor: '#6A2E17', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3, shadowRadius: 3, elevation: 4,
  },
  tabs: { flexDirection: 'row', gap: 3 },
  tab: { flex: 1, height: 36, paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  activeTab: { backgroundColor: '#FFF3C7', borderWidth: 1, borderColor: '#FFD37B' },
  tabText: { color: '#744519', fontSize: 10, fontWeight: '900', textAlign: 'center' },
  activeTabText: { color: '#553A18' },
  tabUnderline: { position: 'absolute', bottom: 2, width: 20, height: 3, borderRadius: 2, backgroundColor: '#EE813C' },

  // Compact wooden item cards sized for the three-column shop grid.
  card: {
    width: '31.5%', height: 108, marginBottom: 8, borderRadius: 10,
    paddingHorizontal: 6, paddingTop: 7, paddingBottom: 7,
    backgroundColor: '#C9782B', borderWidth: 2, borderTopColor: '#FFD285',
    borderLeftColor: '#F4AD54', borderRightColor: '#AD5A24', borderBottomColor: '#8E411B',
    overflow: 'hidden', shadowColor: '#4E2117',
    shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.24, shadowRadius: 2, elevation: 3,
  },
  bannerCard: { paddingHorizontal: 4 },
  cardInset: {
    position: 'absolute', top: 3, right: 3, bottom: 3, left: 3,
    borderRadius: 7, backgroundColor: '#FFF2D8', borderWidth: 1, borderColor: '#F8D79D',
  },
  preview: {
    height: 38, width: '100%', alignItems: 'center', justifyContent: 'center',
    padding: 2, borderRadius: 6, backgroundColor: '#FFF9EC',
    borderWidth: 1, borderColor: '#F0D8B2', overflow: 'hidden',
  },
  bannerPreview: {
    padding: 0, borderWidth: 0, backgroundColor: '#FFF9EC',
    borderTopLeftRadius: 6, borderTopRightRadius: 6,
    borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
  },
  bannerImage: { width: '100%', height: '100%' },
  iconPreview: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 2,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
    alignItems: 'center', justifyContent: 'center',
  },
  cardBody: { flex: 1, width: '100%', paddingHorizontal: 1, paddingTop: 2, alignItems: 'center' },
  itemName: {
    color: '#553A18', fontSize: 8, lineHeight: 10, fontWeight: '900',
    width: '100%', textAlign: 'center', minHeight: 20, letterSpacing: 0.03,
  },
  itemType: {
    color: '#9A6C32', fontSize: 8, lineHeight: 10, fontWeight: '700',
    width: '100%', textTransform: 'capitalize', textAlign: 'center', marginBottom: 1,
  },
  buyButton: {
    width: '100%', height: 20, marginTop: 'auto', borderRadius: 6,
    backgroundColor: '#F57431', borderWidth: 1.5, borderColor: '#FFAE60',
    flexDirection: 'row', gap: 1, alignItems: 'center', justifyContent: 'center',
  },
  disabledButton: { backgroundColor: '#E8DDD0', borderColor: '#E8DDD0' },
  buyText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900' },
  disabledText: { color: '#756F61' },

  // Loading placeholders use the same card spacing as real products.
  skeletonCard: {
    width: '31.5%', height: 108, marginBottom: 8, borderRadius: 10,
    paddingHorizontal: 6, paddingTop: 7, paddingBottom: 7,
    backgroundColor: '#FFF0D3', borderWidth: 2, borderColor: '#DDA054',
  },
  skeletonIcon: {
    width: 24, height: 24, borderRadius: 8, borderWidth: 2,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
    alignItems: 'center', justifyContent: 'center',
  },
  skeletonFrame: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 3,
    borderColor: '#FFE9A8', backgroundColor: '#F5A514',
  },
  skeletonName: { width: '85%', height: 16, marginTop: 2, borderRadius: 5, backgroundColor: '#E8DDD0' },
  skeletonButton: { width: '100%', height: 20, marginTop: 'auto', borderRadius: 7, backgroundColor: '#E8DDD0' },

  // Page controls sit on the shop counter below the item grid.
  pagination: {
    position: 'absolute', bottom: -39, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
  },
  pageButton: {
    width: 34, height: 28, borderRadius: 9, backgroundColor: '#F57431',
    borderWidth: 2, borderColor: '#FFB369', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#7A3516', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.24, shadowRadius: 2, elevation: 2,
  },
  pageButtonDisabled: { backgroundColor: '#E8DDD0', borderColor: '#D8C8B6', shadowOpacity: 0, elevation: 0 },
  pageLabel: {
    minWidth: 80, height: 27, paddingHorizontal: 8, borderRadius: 14,
    backgroundColor: '#FFF8DD', borderWidth: 1, borderColor: '#E8C574',
    alignItems: 'center', justifyContent: 'center',
  },
  pageLabelText: { color: '#7A4A19', fontSize: 10, fontWeight: '900' },

  // Empty and error states.
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  message: { color: '#8A572D', textAlign: 'center', marginTop: 10, fontWeight: '700' },

  // Item preview dialog.
  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(48, 27, 10, 0.6)',
    justifyContent: 'center', alignItems: 'center', padding: 24,
  },
  modalCard: {
    width: '100%', maxWidth: 380, maxHeight: '90%', backgroundColor: '#FFF8EC',
    borderRadius: 22, borderWidth: 3, borderColor: '#E9AA56', overflow: 'hidden',
  },
  modalClose: { alignSelf: 'flex-end', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  modalContent: { paddingHorizontal: 20, paddingBottom: 24, gap: 12, alignItems: 'center' },
  modalHeading: { fontSize: 14, fontWeight: '800', color: '#9A6C32' },
  modalPreview: {
    width: '100%', minHeight: 160, borderRadius: 14, overflow: 'hidden',
    backgroundColor: '#F4D591', alignItems: 'center', justifyContent: 'center',
  },
  modalName: { fontSize: 22, fontWeight: '900', color: '#553A18', textAlign: 'center' },
  modalType: { fontSize: 13, color: '#9A6C32', textAlign: 'center' },
  modalBuy: {
    width: '100%', minHeight: 48, padding: 12, borderRadius: 12,
    backgroundColor: '#F57431', alignItems: 'center', justifyContent: 'center',
  },
  modalBuyText: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
});
