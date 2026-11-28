window.__ModuleLoader__.load({
  id: "dsh-session-groups",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    /**
     * dsh-session-tree, browser half.
     *
     * DSH's sidebar renders Workspaces and their Sessions. This plugin adds a
     * user-defined folder tree *inside* each Workspace without touching the
     * official React tree: group headers are ordinary DOM nodes inserted into
     * the Workspace section, and session rows are ordered with CSS `order`.
     * Group membership is metadata (a host JSON file, cached in localStorage)
     * and never changes a Session's cwd, log, archive state, or Workspace.
     *
     * The integration surface is deliberately attribute-based:
     *   [data-row-key="workspace:<id>"]  Workspace header
     *   [data-row-key="session:<id>"]    Session row (direct child of section)
     *   [data-row-key="overflow:<id>"]   the "show more" row
     * Those attributes are part of the official DOM contract (the React row
     * keys); hashed CSS-module class names are not used.
     */

    const MARK = "dsh-session-tree";
    const DEBUG = false;
    const STORAGE_KEY = "dsh-session-tree.state.v1";
    const HOST_CHANNEL = "/session-tree";
    const BROADCAST_NAME = "dsh-session-tree";
    const HOST_SAVE_DELAY = 250;
    const GROUP_MIME = "application/x-dsh-session-tree-group";
    const UNGROUPED = "__ungrouped__";
    const INDENT_BASE = 12;
    const INDENT_STEP = 14;
    const OVERFLOW_ORDER = 900001;
    const EXPAND_ATTEMPT_LIMIT = 10;
    const HISTORY_LIMIT = 50;
    const TOAST_LIMIT = 3;
    const PENDING_RENAME_LABEL = "new-group";
    const SESSION_MIME = "application/x-dsh-session-tree-session";
    const GROUP_COLORS = ["blue", "green", "orange", "purple", "red", "teal", "pink", "gray"];
    const GROUP_ICONS = ["folder", "star", "bug", "book", "bulb", "flask"];
    const AUTO_EXPAND_MODES = ["always", "never", "groupedOnly"];
    const LONG_PRESS_MS = 500;
    const MOVE_MENU_FLAT_LIMIT = 12;

    const ICONS = {
      chevron:
        '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5 10.5 8 6 12.5"/></svg>',
      folder:
        '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.2 4.6c0-.7.5-1.2 1.2-1.2h2.1l1.2 1.4h4.9c.7 0 1.2.5 1.2 1.2v6.2c0 .7-.5 1.2-1.2 1.2H3.4c-.7 0-1.2-.5-1.2-1.2V4.6Z"/></svg>',
      plus:
        '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M8 3.5v9M3.5 8h9"/></svg>',
      pencil:
        '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l.9-3.1 6.7-6.7 2.2 2.2-6.7 6.7L3 13Z"/><path d="M9.8 4l2.2 2.2"/></svg>',
      trash:
        '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.5h9M6.2 4.5V3h3.6v1.5M5 4.5l.5 8h5l.5-8"/></svg>',
      star:
        '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M8 2.4l1.7 3.5 3.8.5-2.8 2.7.7 3.8L8 11l-3.4 1.9.7-3.8L2.5 6.4l3.8-.5L8 2.4Z"/></svg>',
      bug:
        '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"><path d="M5.4 5.4a2.6 2.6 0 0 1 5.2 0"/><rect x="4.4" y="5.4" width="7.2" height="6.8" rx="2.2"/><path d="M2.8 8h1.6M11.6 8h1.6M3.4 11h1M11.6 11h1"/></svg>',
      book:
        '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><path d="M3 3.4h4.1c.6 0 1 .4 1 1v8.2c0-.6-.4-1-1-1H3V3.4Z"/><path d="M13 3.4H8.9c-.6 0-1 .4-1 1v8.2c0-.6.4-1 1-1H13V3.4Z"/></svg>',
      bulb:
        '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.2a3.6 3.6 0 0 0-2 6.6V12h4V8.8a3.6 3.6 0 0 0-2-6.6Z"/><path d="M6.4 12.4h3.2M6.9 14h2.2"/></svg>',
      flask:
        '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.4 2.5h3.2M7 2.5v3.2L4.4 12c-.3.6.1 1.3.8 1.3h5.6c.7 0 1.1-.7.8-1.3L9 5.7V2.5"/></svg>',
    };

    const STRINGS = {
      zh: {
        newGroup: "新建分组",
        newSession: "新建会话",
        newSessionInGroup: "在此分组新建会话",
        sessionCreateFailed: "新建会话失败",
        newSubgroup: "新建子分组",
        rename: "重命名",
        deleteGroup: "删除分组",
        deleteTitle: "删除分组",
        deleteMessage: "删除「{name}」后，其中的会话和子分组会移到上一级，不会被删除。",
        ungrouped: "未分组",
        moveSession: "移动会话",
        noGroups: "暂无分组",
        orderSessions: "排序",
        orderGroups: "分组排序",
        orderByName: "按名称排序",
        orderTop: "移到最前",
        orderUp: "上移",
        orderDown: "下移",
        orderBottom: "移到最后",
        orderReset: "恢复默认顺序",
        removeFromGroup: "移出分组",
        newGroupAndMove: "新建分组并移入",
        showAll: "显示全部会话",
        expandAllGroups: "展开全部分组",
        collapseAllGroups: "折叠全部分组",
        nameLabel: "分组名称",
        namePlaceholder: "例如：需求分析",
        create: "创建",
        cancel: "取消",
        confirm: "确定",
        delete: "删除",
        expand: "展开",
        collapse: "折叠",
        groupDefault: "新分组",
        shownAll: "已展开全部会话",
        nameRequired: "请输入分组名称",
        moveTop: "移到顶层",
        emptyGroup: "空分组",
        groupMoved: "分组已移动",
        exportData: "导出分组数据",
        importData: "导入分组数据",
        exported: "分组数据已导出",
        importTitle: "导入分组数据",
        importMessage: "将用导入文件替换当前分组：{groups} 个分组、{sessions} 个已归类会话。此操作不会删除任何会话。",
        importConfirm: "替换",
        imported: "分组数据已导入",
        importFailed: "导入失败：文件不是有效的分组数据",
        exportFailed: "导出失败",
        importClearMessage: "导入文件不含任何分组：将清空当前所有分组（当前 {groups} 个），会话本身不会被删除。",
        importMergeMessage: "将把导入文件合并到当前分组：新增 {added} 组、更新 {updated} 组、归类变更 {changes} 条。现有分组和会话不会被删除。",
        importModeLabel: "导入方式",
        importModeReplace: "替换",
        importModeMerge: "合并",
        previewAdd: "将新增 {n} 组",
        previewUpdate: "将更新 {m} 组",
        previewChange: "归类变更 {k} 条",
        importedMerged: "分组数据已合并",
        importMergeData: "合并导入分组数据",
        importNothing: "没有需要合并的改动",
        autoExpand: "自动展开会话",
        autoExpandAlways: "总是",
        autoExpandNever: "从不",
        autoExpandGroupedOnly: "仅当分组会话被隐藏时",
        autoExpandChanged: "自动展开策略已更新",
        autoExpandNeverHint: "有分组会话被原生「显示更多」隐藏；可在工作区右键「自动展开会话」中改为自动展开",
        appearance: "外观",
        appearanceChanged: "分组外观已更新",
        colorBlue: "蓝",
        colorGreen: "绿",
        colorOrange: "橙",
        colorPurple: "紫",
        colorRed: "红",
        colorTeal: "青",
        colorPink: "粉",
        colorGray: "灰",
        iconFolder: "文件夹",
        iconStar: "星标",
        iconBug: "缺陷",
        iconBook: "文档",
        iconBulb: "想法",
        iconFlask: "实验",
        newGroupHint: "新建分组",
        manageGroups: "管理分组",
        manageGroupsTitle: "管理分组",
        filterGroups: "按名称过滤",
        selectAll: "全选",
        selectNone: "清除选择",
        selectedCount: "已选 {n} 个分组",
        moveSelectedTo: "移动到…",
        moveToTopLevel: "顶层",
        deleteSelected: "删除所选",
        deleteSelectedTitle: "删除所选分组",
        deleteSelectedMessage: "将删除 {n} 个分组；其中的会话和子分组会移到上一级，不会被删除。",
        deleteSelectedDone: "已删除 {n} 个分组",
        close: "关闭",
        panelEmpty: "暂无分组",
        moveBucketOther: "其他",
        clearGroups: "清空分组",
        clearGroupsTitle: "清空分组",
        clearGroupsMessage: "将清空「{name}」的全部分组（当前 {groups} 个），会话本身不会被删除。",
        groupsCleared: "分组已清空",
        saveFailed: "分组数据保存失败，已保留在浏览器本地存储",
        externalUpdate: "已同步另一个窗口的分组更新",
        hostUnavailable: "宿主持久化不可用，分组仅保存在浏览器 localStorage",
        groupRenamed: "分组已重命名",
        orderChanged: "排序已更新",
        sessionMoved: "会话已移动",
        sessionMovedTo: "会话已移动到「{name}」",
        sessionMovedOut: "会话已移出分组",
        groupDeleted: "已删除分组「{name}」",
        sessionOrderChanged: "会话顺序已更新",
        groupOrderChanged: "分组顺序已更新",
        orderResetDone: "已恢复默认顺序",
        miniMenuUnavailable: "右键菜单不可用",
        groupCrossWorkspace: "分组不能跨工作区移动",
        sessionCrossWorkspace: "会话不能跨工作区移动",
        unsupportedDrop: "不支持拖入的内容",
        undoneAction: "已撤销：{action}",
        redoneAction: "已重做：{action}",
        nothingToUndo: "没有可撤销的操作",
        nothingToRedo: "没有可重做的操作",
      },
      en: {
        newGroup: "New group",
        newSession: "New session",
        newSessionInGroup: "New session in this group",
        sessionCreateFailed: "Could not create a session",
        newSubgroup: "New subgroup",
        rename: "Rename",
        deleteGroup: "Delete group",
        deleteTitle: "Delete group",
        deleteMessage: "Deleting “{name}” moves its sessions and subgroups up one level. Nothing is deleted.",
        ungrouped: "Ungrouped",
        moveSession: "Move session",
        noGroups: "No groups yet",
        orderSessions: "Order",
        orderGroups: "Order groups",
        orderByName: "Sort by name",
        orderTop: "Move to first",
        orderUp: "Move up",
        orderDown: "Move down",
        orderBottom: "Move to last",
        orderReset: "Reset order",
        removeFromGroup: "Remove from group",
        newGroupAndMove: "New group and move here",
        showAll: "Show all sessions",
        expandAllGroups: "Expand all groups",
        collapseAllGroups: "Collapse all groups",
        nameLabel: "Group name",
        namePlaceholder: "e.g. Requirements",
        create: "Create",
        cancel: "Cancel",
        confirm: "Confirm",
        delete: "Delete",
        expand: "Expand",
        collapse: "Collapse",
        groupDefault: "New group",
        shownAll: "All sessions are shown",
        nameRequired: "Enter a group name",
        moveTop: "Move to top level",
        emptyGroup: "Empty group",
        groupMoved: "Group moved",
        exportData: "Export group data",
        importData: "Import group data",
        exported: "Group data exported",
        importTitle: "Import group data",
        importMessage: "Replaces the current groups with the imported file: {groups} groups and {sessions} grouped sessions. No session is ever deleted.",
        importConfirm: "Replace",
        imported: "Group data imported",
        importFailed: "Import failed: the file is not valid group data",
        exportFailed: "Export failed",
        importClearMessage: "The imported file contains no groups: this clears all current groups ({groups}). No session is deleted.",
        importMergeMessage: "Merges the imported file into the current groups: {added} new, {updated} updated and {changes} classification changes. No existing group or session is deleted.",
        importModeLabel: "Import mode",
        importModeReplace: "Replace",
        importModeMerge: "Merge",
        previewAdd: "{n} group(s) will be added",
        previewUpdate: "{m} group(s) will be updated",
        previewChange: "{k} classification change(s)",
        importedMerged: "Group data merged",
        importMergeData: "Merged group import",
        importNothing: "Nothing to merge",
        autoExpand: "Auto-expand sessions",
        autoExpandAlways: "Always",
        autoExpandNever: "Never",
        autoExpandGroupedOnly: "Only when grouped sessions are hidden",
        autoExpandChanged: "Auto-expand policy updated",
        autoExpandNeverHint: "Grouped sessions are hidden behind “Show more”; change this from the workspace menu → Auto-expand sessions",
        appearance: "Appearance",
        appearanceChanged: "Group appearance updated",
        colorBlue: "Blue",
        colorGreen: "Green",
        colorOrange: "Orange",
        colorPurple: "Purple",
        colorRed: "Red",
        colorTeal: "Teal",
        colorPink: "Pink",
        colorGray: "Gray",
        iconFolder: "Folder",
        iconStar: "Star",
        iconBug: "Bug",
        iconBook: "Document",
        iconBulb: "Idea",
        iconFlask: "Experiment",
        newGroupHint: "New group",
        manageGroups: "Manage groups",
        manageGroupsTitle: "Manage groups",
        filterGroups: "Filter by name",
        selectAll: "Select all",
        selectNone: "Clear selection",
        selectedCount: "{n} group(s) selected",
        moveSelectedTo: "Move to…",
        moveToTopLevel: "Top level",
        deleteSelected: "Delete selected",
        deleteSelectedTitle: "Delete selected groups",
        deleteSelectedMessage: "Deletes {n} group(s). Their sessions and subgroups move up one level and are never deleted.",
        deleteSelectedDone: "Deleted {n} group(s)",
        close: "Close",
        panelEmpty: "No groups yet",
        moveBucketOther: "Other",
        clearGroups: "Clear groups",
        clearGroupsTitle: "Clear groups",
        clearGroupsMessage: "This clears every group in “{name}” (currently {groups}). No session is deleted.",
        groupsCleared: "Groups cleared",
        saveFailed: "Could not save group data; it is still kept in browser storage",
        externalUpdate: "Synced group changes from another window",
        hostUnavailable: "Host storage is unavailable; groups are kept in browser storage only",
        groupRenamed: "Group renamed",
        orderChanged: "Order updated",
        sessionMoved: "Session moved",
        sessionMovedTo: "Session moved to “{name}”",
        sessionMovedOut: "Session removed from its group",
        groupDeleted: "Deleted group “{name}”",
        sessionOrderChanged: "Session order updated",
        groupOrderChanged: "Group order updated",
        orderResetDone: "Default order restored",
        miniMenuUnavailable: "Context menu is unavailable",
        groupCrossWorkspace: "Groups cannot move across workspaces",
        sessionCrossWorkspace: "Sessions cannot move across workspaces",
        unsupportedDrop: "This item cannot be dropped here",
        undoneAction: "Undid {action}",
        redoneAction: "Redid {action}",
        nothingToUndo: "Nothing to undo",
        nothingToRedo: "Nothing to redo",
      },
    };

    const CSS = `
[data-dsh-st-section] { display: flex !important; flex-direction: column; }
[data-dsh-st-container] { display: contents; }
.dsh-st-groups-hidden { display: none !important; }
.dsh-st-group {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  margin-top: 2px;
  padding: 2px 8px 2px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px) + var(--dsh-workspace-indent, 0px) + var(--dsh-st-indent, 0px));
  border: 0;
  border-inline: var(--dsh-sidebar-paint-inset, 3px) solid transparent;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5f6368);
  font: 12px/16px var(--dsw-font-family, system-ui, -apple-system, "Segoe UI", sans-serif);
  text-align: start;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
}
@media (hover: hover) {
  .dsh-st-group:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.04)); }
}
.dsh-st-group:focus-visible { outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-alias-state-business-primary, #2563eb); outline-offset: -2px; }
.dsh-st-group.dsh-st-drop { background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 14%, transparent); box-shadow: inset 0 0 0 1px var(--dsw-alias-state-business-primary, #2563eb); }
.dsh-st-group.dsh-st-editing { cursor: default; }
.dsh-st-insert-before { box-shadow: inset 0 2px 0 0 var(--dsw-alias-state-business-primary, #2563eb); }
.dsh-st-insert-after { box-shadow: inset 0 -2px 0 0 var(--dsw-alias-state-business-primary, #2563eb); }
body[data-ds-dark-theme] .dsh-st-insert-before,
body[data-ds-dark-theme] .dsh-st-insert-after { box-shadow: inset 0 2px 0 0 var(--dsw-alias-state-business-primary, #5b8cff); }
body[data-ds-dark-theme] .dsh-st-insert-after { box-shadow: inset 0 -2px 0 0 var(--dsw-alias-state-business-primary, #5b8cff); }
.dsh-st-chevron { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; color: var(--dsw-alias-label-tertiary, #8a8f98); transition: transform 0.15s var(--ds-ease-in-out, ease); }
.dsh-st-group[aria-expanded="true"] .dsh-st-chevron { transform: rotate(90deg); }
.dsh-st-folder { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--dsw-alias-label-tertiary, #8a8f98); }
.dsh-st-group[data-dsh-st-virtual="1"] .dsh-st-folder { opacity: 0.5; }
/* R6: eight preset colours; mid-tone values stay readable on light and dark. */
.dsh-st-group[data-dsh-st-color="blue"] .dsh-st-folder { color: #2f6feb; }
.dsh-st-group[data-dsh-st-color="green"] .dsh-st-folder { color: #2e9e5b; }
.dsh-st-group[data-dsh-st-color="orange"] .dsh-st-folder { color: #d97706; }
.dsh-st-group[data-dsh-st-color="purple"] .dsh-st-folder { color: #7c3aed; }
.dsh-st-group[data-dsh-st-color="red"] .dsh-st-folder { color: #dc2626; }
.dsh-st-group[data-dsh-st-color="teal"] .dsh-st-folder { color: #0d9488; }
.dsh-st-group[data-dsh-st-color="pink"] .dsh-st-folder { color: #db2777; }
.dsh-st-group[data-dsh-st-color="gray"] .dsh-st-folder { color: #6b7280; }
/* R14: empty groups are visibly quieter. */
.dsh-st-group.dsh-st-empty .dsh-st-folder { opacity: 0.45; }
.dsh-st-group.dsh-st-empty .dsh-st-name { color: var(--dsw-alias-label-tertiary, #8a8f98); }
.dsh-st-newgroup {
  display: none;
  box-sizing: border-box;
  align-items: center;
  gap: 6px;
  min-height: 26px;
  margin-top: 2px;
  padding: 2px 8px 2px calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px) + var(--dsh-workspace-indent, 0px) + 22px);
  border: 0;
  border-radius: var(--dsw-radius-md, 12px);
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8a8f98);
  font: 12px/16px var(--dsw-font-family, system-ui, -apple-system, "Segoe UI", sans-serif);
  text-align: start;
  cursor: pointer;
}
[data-dsh-st-section]:hover .dsh-st-newgroup { display: flex; }
.dsh-st-newgroup:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.04)); color: var(--dsw-alias-label-secondary, #5f6368); }
.dsh-st-newgroup:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary, #2563eb); outline-offset: -2px; }
/* R10: touch devices have no hover, so the row actions stay visible and the
   group title opens its menu on a long press. */
@media (hover: none) {
  .dsh-st-group .dsh-st-actions { display: inline-flex !important; opacity: 0.72; }
  .dsh-st-newgroup { display: flex; }
  .dsh-st-group, .dsh-st-newgroup { min-height: 34px; }
}
.dsh-st-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-st-count { flex: none; color: var(--dsw-alias-label-tertiary, #8a8f98); font-size: 10px; line-height: 16px; }
.dsh-st-actions { flex: none; display: none; align-items: center; gap: 2px; }
@media (hover: hover) {
  .dsh-st-group:hover .dsh-st-actions { display: inline-flex; }
}
.dsh-st-group:focus-within .dsh-st-actions,
.dsh-st-group.dsh-st-editing .dsh-st-actions { display: inline-flex; }
.dsh-st-group[data-dsh-st-virtual="1"] .dsh-st-actions { display: none !important; }
.dsh-st-action {
  box-sizing: border-box;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--dsw-alias-label-tertiary, #8a8f98);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.dsh-st-action:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.06)); color: var(--dsw-alias-label-secondary, #5f6368); }
.dsh-st-action.dsh-st-danger:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 12%, transparent); color: var(--dsw-alias-state-error-primary, #dc2626); }
.dsh-st-input {
  box-sizing: border-box;
  width: 100%;
  min-width: 40px;
  padding: 0 3px;
  border: 0.5px solid var(--dsw-alias-border-l4, #c9ccd1);
  border-radius: var(--dsw-radius-sm, 4px);
  background: var(--dsw-alias-button-elevated-fill, #fff);
  color: inherit;
  font: inherit;
  line-height: 18px;
  outline: none;
}
.dsh-st-input:focus { border-color: var(--dsw-alias-state-business-primary, #2563eb); }
[data-dsh-st-depth] {
  padding-inline-start: calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px) + var(--dsh-workspace-indent, 0px) + var(--dsh-st-indent, 0px)) !important;
}
[data-dsh-st-hidden="1"] { display: none !important; }
.dsh-st-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2147483600;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--dsw-alias-bg-mask-1, rgba(15, 18, 22, 0.3));
  animation: dsh-st-fade 0.12s ease-out;
}
.dsh-st-dialog {
  box-sizing: border-box;
  width: min(380px, calc(100vw - 48px));
  padding: 18px;
  border-radius: 12px;
  /* --dsw-alias-bg-elevated is not a token in DSH 0.2.2-rc.5; the elevated
     surface for floating panels is --dsw-alias-bg-layer-2 (light #fff / dark 850). */
  background: var(--dsw-alias-bg-layer-2, #fff);
  color: var(--dsw-alias-label-primary, #1f2328);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.24);
  font: 13px/1.55 var(--dsw-font-family, system-ui, -apple-system, "Segoe UI", sans-serif);
}
.dsh-st-dialog-title { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
.dsh-st-dialog-message { margin: 0 0 14px; color: var(--dsw-alias-label-secondary, #5f6368); }
.dsh-st-dialog-label { display: block; margin-bottom: 6px; color: var(--dsw-alias-label-secondary, #5f6368); font-size: 12px; }
.dsh-st-dialog-field {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l4, #c9ccd1);
  border-radius: 6px;
  background: var(--dsw-alias-button-elevated-fill, #fff);
  color: var(--dsw-alias-label-primary, #1f2328);
  font: inherit;
  outline: none;
}
.dsh-st-dialog-field:focus { border-color: var(--dsw-alias-state-business-primary, #2563eb); }
.dsh-st-dialog-error { min-height: 18px; margin-top: 6px; color: var(--dsw-alias-state-error-primary, #dc2626); font-size: 12px; }
.dsh-st-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
.dsh-st-modes { display: flex; gap: 6px; margin: 0 0 12px; }
.dsh-st-mode {
  flex: 1 1 0;
  height: 28px;
  border: 0.5px solid var(--dsw-alias-border-l4, #c9ccd1);
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #5f6368);
  font: inherit;
  cursor: pointer;
}
.dsh-st-mode[aria-pressed="true"] {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill, #1f2328);
  color: var(--dsw-alias-label-primary-foreground, #fff);
}
.dsh-st-mode:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.04)); }
.dsh-st-mode[aria-pressed="true"]:hover { background: var(--dsw-alias-button-primary-fill, #1f2328); filter: brightness(1.04); }
/* Keyboard focus rings for our own controls, using the theme's ring tokens
   (the UA auto ring would otherwise paint black in both themes). */
.dsh-st-btn:focus-visible,
.dsh-st-mode:focus-visible,
.dsh-st-action:focus-visible,
.dsh-st-panel-check:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2563eb));
  outline-offset: 1px;
}
.dsh-st-preview { margin: 0 0 4px; padding-inline-start: 18px; color: var(--dsw-alias-label-secondary, #5f6368); font-size: 12px; line-height: 1.6; }
.dsh-st-preview-item { list-style: disc; }
.dsh-st-panel { width: min(460px, calc(100vw - 48px)); }
.dsh-st-panel-list {
  box-sizing: border-box;
  max-height: 260px;
  overflow: auto;
  margin: 10px 0;
  border: 0.5px solid var(--dsw-alias-border-l4, #c9ccd1);
  border-radius: 8px;
  padding: 4px;
}
.dsh-st-panel-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 26px;
  padding-inline-start: calc(var(--dsh-st-panel-indent, 0px) + 4px);
  border-radius: 6px;
  cursor: pointer;
}
.dsh-st-panel-row:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.04)); }
.dsh-st-panel-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-st-panel-check { flex: none; }
.dsh-st-panel-empty { margin: 8px; color: var(--dsw-alias-label-tertiary, #8a8f98); font-size: 12px; }
.dsh-st-panel-toolbar { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.dsh-st-panel-toolbar .dsh-st-btn { height: 26px; padding: 0 8px; font-size: 12px; }
.dsh-st-panel-select {
  flex: 1 1 140px;
  height: 26px;
  border: 0.5px solid var(--dsw-alias-border-l4, #c9ccd1);
  border-radius: 6px;
  background: var(--dsw-alias-button-elevated-fill, #fff);
  color: var(--dsw-alias-label-primary, #1f2328);
  font: 12px/1 var(--dsw-font-family, system-ui, sans-serif);
}
.dsh-st-btn {
  height: 30px;
  padding: 0 12px;
  border: 0.5px solid var(--dsw-alias-border-l4, #c9ccd1);
  border-radius: 6px;
  background: var(--dsw-alias-button-elevated-fill, #fff);
  color: var(--dsw-alias-label-primary, #1f2328);
  font: inherit;
  cursor: pointer;
}
.dsh-st-btn:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(0, 0, 0, 0.04)); }
.dsh-st-btn-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill, #1f2328); color: var(--dsw-alias-label-primary-foreground, #fff); }
.dsh-st-btn-primary:hover { background: var(--dsw-alias-button-primary-fill, #1f2328); filter: brightness(1.06); }
.dsh-st-btn-danger { border-color: transparent; background: var(--dsw-alias-state-error-primary, #dc2626); color: var(--dsw-alias-label-on-color, #fff); }
.dsh-st-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.dsh-st-toasts {
  position: fixed;
  left: 50%;
  bottom: 28px;
  z-index: 2147483700;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;
}
.dsh-st-toast {
  max-width: min(420px, calc(100vw - 48px));
  padding: 8px 14px;
  border-radius: 8px;
  /* The hovercard palette is dark in both themes, so the toast keeps the same
     contrast in light and dark mode instead of turning into a white block. */
  background: var(--dsw-alias-hovercard-bg, rgba(24, 28, 33, 0.92));
  color: var(--dsw-alias-hovercard-label-primary, #fff);
  font: 12px/18px var(--dsw-font-family, system-ui, -apple-system, "Segoe UI", sans-serif);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
  animation: dsh-st-fade 0.14s ease-out;
}
@keyframes dsh-st-fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .dsh-st-chevron, .dsh-st-backdrop, .dsh-st-toast { transition: none; animation: none; }
}

/* Dark theme.
   DSH 0.2.2-rc.5 resolves light/dark/system in its theme runtime and mirrors
   the result onto body[data-ds-dark-theme] (dsh-client-ui-theme
   src/boot-theme.ts, src/client/index.ts). That attribute — not
   prefers-color-scheme -- is authoritative, because an explicit light
   preference must win over a dark OS. Every surface below either uses a
   --dsw-alias-* token that the theme already redefines (checked by
   D:\\DSH-review\\test-theme.mjs) or is covered by this block: only genuinely
   raw colours (shadows, drag outline) need a dark value. */
body[data-ds-dark-theme] .dsh-st-dialog {
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.55);
}
body[data-ds-dark-theme] .dsh-st-toast {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
}
body[data-ds-dark-theme] .dsh-st-group {
  color: var(--dsw-alias-label-secondary, #c8ccd2);
}
body[data-ds-dark-theme] .dsh-st-input,
body[data-ds-dark-theme] .dsh-st-dialog-field {
  background: var(--dsw-alias-bg-layer-2, #2c2c2e);
  color: var(--dsw-alias-label-primary, #f2f4f7);
  border-color: var(--dsw-alias-border-l4, rgba(255, 255, 255, 0.2));
}
body[data-ds-dark-theme] .dsh-st-btn:not(.dsh-st-btn-primary):not(.dsh-st-btn-danger) {
  background: var(--dsw-alias-button-elevated-fill, #35353c);
  color: var(--dsw-alias-label-primary, #f2f4f7);
  border-color: var(--dsw-alias-border-l4, rgba(255, 255, 255, 0.2));
}
body[data-ds-dark-theme] .dsh-st-btn:not(.dsh-st-btn-primary):not(.dsh-st-btn-danger):hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08));
}
`;

    // ---------------------------------------------------------------------
    // Runtime state
    // ---------------------------------------------------------------------

    /** @type {{ version: number, workspaces: Record<string, WorkspaceState> }} */
    let state = emptyState();
    let ctxRef = null;
    let observer = null;
    let styleEl = null;
    let scheduled = false;
    let applying = false;
    let applyQueued = false;
    let disposed = false;
    let storageHandler = null;
    let editing = null;
    let toastEl = null;
    let toastElsHost = null;
    let dialogEls = [];
    let hostRpc = null;
    let hostMode = false;
    let hostSaveTimer = null;
    let hostSaving = false;
    let hostSaveQueued = false;
    let hostSaveWarned = false;
    let hostLoaded = false;
    let hostRevision = 0;
    let dirty = false;
    let hostUnavailableWarned = false;
    let hydrateRetryTimer = null;
    let hydrateGeneration = 0;
    let hydrateRetryDelays = [1000, 4000, 16000];
    let historyPast = [];
    let historyFuture = [];
    let txn = null;
    let replaying = false;
    let historyShortcutDisposer = null;
    let dragSessionState = null;
    let rovingFocus = null;
    let suppressClickUntil = 0;
    const sessionDragBound = new WeakSet();
    const expandedAttempted = new Set();
    const autoExpandWarned = new Set();
    const expanding = new Set();
    const expandAttempts = new Map();
    const sectionUis = new Map();
    const instance = { dispose: null };

    function emptyState() {
      return { version: 1, revision: 0, workspaces: {} };
    }

    function uid(prefix) {
      return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    }

    function isZh() {
      const lang = (document.documentElement.lang || navigator.language || "").toLowerCase();
      return lang.startsWith("zh");
    }

    function t(key, vars) {
      const table = isZh() ? STRINGS.zh : STRINGS.en;
      let text = table[key] ?? STRINGS.en[key] ?? key;
      if (vars) {
        for (const [name, value] of Object.entries(vars)) text = text.split("{" + name + "}").join(String(value));
      }
      return text;
    }

    function icon(name) {
      const span = document.createElement("span");
      span.className = "dsh-st-icon";
      span.innerHTML = ICONS[name] || "";
      return span;
    }

    function delay(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    let debugEl = null;
    function debug(text, isError) {
      if (!DEBUG || typeof document === "undefined" || !document.body) return;
      if (!debugEl || !debugEl.isConnected) {
        debugEl = document.createElement("div");
        debugEl.id = MARK + "-debug";
        debugEl.style.cssText =
          "position:fixed;right:10px;bottom:10px;z-index:2147483750;" +
          "max-width:900px;padding:4px 8px;border-radius:6px;" +
          "font:11px/16px ui-monospace,Consolas,monospace;color:#fff;" +
          "background:rgba(24,28,33,.9);pointer-events:none;white-space:pre-wrap";
        document.body.append(debugEl);
      }
      debugEl.textContent = String(text);
      debugEl.style.background = isError ? "rgba(180,28,28,.94)" : "rgba(24,28,33,.9)";
    }

    function normalizePath(value) {
      return String(value || "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
    }

    function getService(name) {
      try {
        if (!ctxRef) return undefined;
        if (typeof ctxRef.get === "function") {
          const value = ctxRef.get(name);
          if (value !== undefined && value !== null) return value;
        }
        return ctxRef[name];
      } catch {
        return undefined;
      }
    }

    // ---------------------------------------------------------------------
    // Persistence
    // ---------------------------------------------------------------------

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return emptyState();
        return sanitizeState(JSON.parse(raw));
      } catch (error) {
        console.warn("[" + MARK + "] could not read saved groups", error);
        return emptyState();
      }
    }

    function writeLocalCache() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (error) {
        console.warn("[" + MARK + "] could not save groups", error);
      }
    }

    function saveState(force) {
      // Drop workspace entries this plugin created and never used (creating a
      // group and cancelling used to leave an empty workspace behind).
      pruneEmptyWorkspaces();
      // Another window may be ahead of this one; never overwrite a newer
      // revision with stale in-memory groups. Import/reset pass `true`
      // because replacing everything is the explicit intent.
      const stored = loadState();
      const storedRevision = Number.isFinite(stored.revision) ? stored.revision : 0;
      const localRevision = Number.isFinite(state.revision) ? state.revision : 0;
      if (!force && storedRevision > localRevision) {
        state = stored;
        pruneEmptyWorkspaces();
        // A snapshot written by another window is a new lineage: mixing it
        // into this window's history would undo into a foreign tree.
        clearHistory();
        scheduleApply();
        toast(t("externalUpdate"));
        return;
      }
      dirty = true;
      const base = Math.max(localRevision, hostRevision, storedRevision);
      state.revision = base + 1;
      writeLocalCache();
      if (hostMode) scheduleHostSave();
    }

    function hasGroupData(value) {
      if (!value || value.version !== 1 || !value.workspaces || typeof value.workspaces !== "object") {
        return false;
      }
      return Object.values(value.workspaces).some(
        (workspace) => workspace && Array.isArray(workspace.groups) && workspace.groups.length > 0,
      );
    }

    function scheduleHostSave() {
      if (!hostRpc) return;
      if (hostSaveTimer !== null) clearTimeout(hostSaveTimer);
      hostSaveTimer = setTimeout(() => {
        hostSaveTimer = null;
        void flushHostSave();
      }, HOST_SAVE_DELAY);
    }

    async function flushHostSave() {
      if (!hostRpc) return;
      if (hostSaving) {
        hostSaveQueued = true;
        return;
      }
      hostSaving = true;
      let retried = false;
      try {
        for (;;) {
          const snapshot = state;
          const snapshotRevision = Number.isFinite(snapshot.revision) ? snapshot.revision : 0;
          // Send the revision this edit was based on. Hosts that do not know
          // `expectedRevision` ignore it; current hosts use it as a CAS guard
          // so a second window cannot overwrite a newer file.
          const result = await hostRpc.call(HOST_CHANNEL, "save", {
            state: snapshot,
            expectedRevision: hostRevision,
          });
          if (result && result.ok === true) {
            hostRevision = Math.max(hostRevision, snapshotRevision);
            hostSaveWarned = false;
            return;
          }
          const code = result && result.error ? result.error.code : undefined;
          if (code === "session-tree/stale-revision" && !retried) {
            retried = true;
            const remote = await loadHostState();
            const remoteRevision = remote && Number.isFinite(remote.revision) ? remote.revision : 0;
            const localRevision = Number.isFinite(state.revision) ? state.revision : 0;
            hostRevision = Math.max(hostRevision, remoteRevision);
            if (remote && remoteRevision >= localRevision) {
              // The other window's edit is at least as new as ours: take it.
              state = sanitizeState(remote);
              clearHistory();
              writeLocalCache();
              scheduleApply();
              toast(t("externalUpdate"));
              return;
            }
            // We have newer edits: retry once against the revision just read.
            continue;
          }
          throw new Error(
            result && result.error && result.error.message ? result.error.message : "save failed",
          );
        }
      } catch (error) {
        console.warn("[" + MARK + "] could not save groups to disk", error);
        if (!hostSaveWarned) {
          hostSaveWarned = true;
          toast(t("saveFailed"));
        }
      } finally {
        hostSaving = false;
        if (hostSaveQueued) {
          hostSaveQueued = false;
          scheduleHostSave();
        }
      }
    }

    async function loadHostState() {
      if (!hostRpc) throw new Error("host connection is unavailable");
      const result = await hostRpc.call(HOST_CHANNEL, "load", {});
      if (!result || result.ok !== true) {
        throw new Error(result && result.error && result.error.message ? result.error.message : "load failed");
      }
      return result.value && result.value.state ? result.value.state : null;
    }

    async function hydrateFromHost(rpc, attempt = 0) {
      hostRpc = rpc;
      const generation = ++hydrateGeneration;
      try {
        const result = await rpc.call(HOST_CHANNEL, "load", {});
        if (generation !== hydrateGeneration) return;
        if (!result || result.ok !== true) {
          throw new Error(result && result.error && result.error.message ? result.error.message : "load failed");
        }
        hostMode = true;
        hostLoaded = true;
        hostUnavailableWarned = false;
        const remote = result.value && result.value.state;
        const localRevision = Number.isFinite(state.revision) ? state.revision : 0;
        const remoteRevision = remote && Number.isFinite(remote.revision) ? remote.revision : 0;
        hostRevision = remoteRevision;

        if (dirty || localRevision > remoteRevision) {
          // The browser has edits the file has not seen (including a reset to
          // an empty tree); push them instead of adopting the older file.
          scheduleHostSave();
        } else if (hasGroupData(remote)) {
          state = sanitizeState(remote);
          clearHistory();
          writeLocalCache();
          scheduleApply();
        } else if (hasGroupData(state)) {
          // First run after upgrading: move the browser's tree onto disk.
          scheduleHostSave();
        }
      } catch (error) {
        if (generation !== hydrateGeneration) return;
        hostMode = false;
        hostLoaded = false;
        console.warn("[" + MARK + "] host storage unavailable, staying on localStorage", error);
        if (attempt < hydrateRetryDelays.length) {
          // The route can be briefly unavailable while the host plugin or the
          // web server is still starting: retry with backoff instead of
          // staying on localStorage until the next full reload.
          const wait = hydrateRetryDelays[attempt];
          if (hydrateRetryTimer !== null) clearTimeout(hydrateRetryTimer);
          const scheduledGeneration = generation;
          hydrateRetryTimer = setTimeout(() => {
            hydrateRetryTimer = null;
            if (!disposed && scheduledGeneration === hydrateGeneration) void hydrateFromHost(rpc, attempt + 1);
          }, wait);
        } else if (!hostUnavailableWarned) {
          hostUnavailableWarned = true;
          toast(t("hostUnavailable"));
        }
      }
    }

    function countState(value) {
      let groups = 0;
      let sessions = 0;
      for (const workspace of Object.values(value.workspaces || {})) {
        if (!workspace) continue;
        groups += Array.isArray(workspace.groups) ? workspace.groups.length : 0;
        sessions += workspace.assignments ? Object.keys(workspace.assignments).length : 0;
      }
      return { groups, sessions };
    }

    function exportPayload() {
      return {
        format: "dsh-session-tree",
        version: 1,
        exportedAt: new Date().toISOString(),
        state,
      };
    }

    function exportJson() {
      return JSON.stringify(exportPayload(), null, 2);
    }

    function exportData() {
      try {
        const blob = new Blob([exportJson()], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "dsh-session-tree-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json";
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast(t("exported"));
      } catch (error) {
        console.error("[" + MARK + "] could not export groups", error);
        toast(t("exportFailed"));
      }
    }

    function importDataFromText(text) {
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        toast(t("importFailed"));
        return;
      }
      const candidate = parsed && typeof parsed === "object" && parsed.state ? parsed.state : parsed;
      // Reject malformed files before offering the destructive "clear" path:
      // only a structurally valid state may replace (or clear) the groups.
      if (
        !candidate ||
        typeof candidate !== "object" ||
        candidate.version !== 1 ||
        !candidate.workspaces ||
        typeof candidate.workspaces !== "object" ||
        Array.isArray(candidate.workspaces)
      ) {
        toast(t("importFailed"));
        return;
      }
      openImportDialog({ next: sanitizeState(candidate) });
    }

    /**
     * Merge an imported state into the current one (R5).
     * Groups are matched by id (so re-importing the same file is idempotent);
     * a new group whose name collides with a sibling gets a unique suffix;
     * assignments and sessionOrder are merged per session.
     */
    function mergeStates(base, incoming) {
      const next = sanitizeState(base);
      const source = sanitizeState(incoming);
      for (const [wsId, ws] of Object.entries(source.workspaces)) {
        let target = next.workspaces[wsId];
        if (!target) {
          target = { groups: [], assignments: {}, sessionOrder: {}, ungroupedCollapsed: false };
          next.workspaces[wsId] = target;
        }
        for (const group of ws.groups) {
          const existing = target.groups.find((candidate) => candidate.id === group.id);
          if (existing) {
            existing.name = uniqueGroupName(target, group.parentId ?? null, group.name, existing.id);
            existing.parentId = group.parentId;
            existing.order = group.order;
            existing.collapsed = group.collapsed;
            if (group.color !== undefined) existing.color = group.color;
            if (group.icon !== undefined) existing.icon = group.icon;
          } else {
            const copy = Object.assign({}, group);
            copy.name = uniqueGroupName(target, group.parentId ?? null, group.name);
            target.groups.push(copy);
          }
        }
        const ids = new Set(target.groups.map((group) => group.id));
        for (const group of target.groups) {
          if (group.parentId && !ids.has(group.parentId)) group.parentId = null;
        }
        for (const [sessionId, groupId] of Object.entries(ws.assignments)) {
          if (ids.has(groupId)) target.assignments[sessionId] = groupId;
        }
        for (const [sessionId, order] of Object.entries(ws.sessionOrder)) {
          if (Number.isFinite(order)) target.sessionOrder[sessionId] = order;
        }
        if (ws.ungroupedCollapsed === true) target.ungroupedCollapsed = true;
      }
      return next;
    }

    /** Counts shown in the import preview; `merged` is the resulting state. */
    function previewMerge(base, incoming) {
      const source = sanitizeState(incoming);
      let added = 0;
      let updated = 0;
      let changes = 0;
      for (const [wsId, ws] of Object.entries(source.workspaces)) {
        const before = base.workspaces ? base.workspaces[wsId] : undefined;
        const ids = new Set((before ? before.groups : []).map((group) => group.id));
        for (const group of ws.groups) {
          if (ids.has(group.id)) updated += 1;
          else added += 1;
        }
        const beforeAssignments = (before && before.assignments) || {};
        for (const [sessionId, groupId] of Object.entries(ws.assignments)) {
          if (beforeAssignments[sessionId] !== groupId) changes += 1;
        }
      }
      return { added, updated, changes, merged: mergeStates(base, source) };
    }

    function clearWorkspaceGroups(wsId) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      withHistory("clearGroups", () => {
        ws.groups = [];
        ws.assignments = {};
        ws.sessionOrder = {};
        ws.ungroupedCollapsed = false;
        expandedAttempted.delete(wsId);
        expandAttempts.delete(wsId);
        saveState();
        scheduleApply();
        toast(t("groupsCleared"));
      });
    }

    function confirmClearGroups(wsId, displayTitle) {
      const ws = getWorkspace(wsId, false);
      const groups = ws ? ws.groups.length : 0;
      if (!groups) return;
      openConfirm({
        title: t("clearGroupsTitle"),
        message: t("clearGroupsMessage", { name: displayTitle || wsId, groups }),
        confirmText: t("clearGroups"),
        danger: true,
        onConfirm: () => clearWorkspaceGroups(wsId),
      });
    }

    function pickImportFile() {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "application/json,.json";
      input.style.display = "none";
      input.addEventListener("change", () => {
        const file = input.files && input.files[0];
        if (!file) {
          input.remove();
          return;
        }
        if (file.size > 4 * 1024 * 1024) {
          input.remove();
          toast(t("importFailed"));
          return;
        }
        file.text().then(
          (text) => {
            input.remove();
            importDataFromText(text);
          },
          (error) => {
            input.remove();
            console.warn("[" + MARK + "] could not read import file", error);
            toast(t("importFailed"));
          },
        );
      });
      document.body.append(input);
      input.click();
    }

    function sanitizeState(raw) {
      if (!raw || typeof raw !== "object" || raw.version !== 1 || !raw.workspaces || typeof raw.workspaces !== "object") {
        return emptyState();
      }
      const next = emptyState();
      next.revision = Number.isFinite(raw.revision) && raw.revision >= 0 ? Math.floor(raw.revision) : 0;
      for (const [wsId, value] of Object.entries(raw.workspaces)) {
        if (!wsId || !value || typeof value !== "object") continue;
        const ws = { groups: [], assignments: {}, sessionOrder: {}, ungroupedCollapsed: value.ungroupedCollapsed === true };
        if (AUTO_EXPAND_MODES.includes(value.autoExpand)) ws.autoExpand = value.autoExpand;
        const ids = new Set();
        for (const group of Array.isArray(value.groups) ? value.groups : []) {
          if (!group || typeof group !== "object") continue;
          const id = typeof group.id === "string" ? group.id : "";
          if (!id || ids.has(id) || id === UNGROUPED) continue;
          ids.add(id);
          const nextGroup = {
            id,
            name: typeof group.name === "string" && group.name.trim() ? group.name.trim().slice(0, 80) : t("groupDefault"),
            parentId: typeof group.parentId === "string" ? group.parentId : null,
            order: Number.isFinite(group.order) ? group.order : 0,
            collapsed: group.collapsed === true,
          };
          // R6: optional appearance fields; unknown values fall back to default
          // (no field) so old files and future values both load fine.
          if (GROUP_COLORS.includes(group.color)) nextGroup.color = group.color;
          if (GROUP_ICONS.includes(group.icon)) nextGroup.icon = group.icon;
          ws.groups.push(nextGroup);
        }
        for (const group of ws.groups) {
          if (group.parentId && !ids.has(group.parentId)) group.parentId = null;
        }
        // Break accidental parent cycles.
        for (const group of ws.groups) {
          const seen = new Set([group.id]);
          let cursor = group.parentId;
          while (cursor) {
            if (seen.has(cursor)) { group.parentId = null; break; }
            seen.add(cursor);
            const parent = ws.groups.find((candidate) => candidate.id === cursor);
            cursor = parent ? parent.parentId : null;
          }
        }
        if (value.assignments && typeof value.assignments === "object") {
          for (const [sessionId, groupId] of Object.entries(value.assignments)) {
            if (typeof sessionId === "string" && typeof groupId === "string" && ids.has(groupId)) {
              ws.assignments[sessionId] = groupId;
            }
          }
        }
        if (value.sessionOrder && typeof value.sessionOrder === "object") {
          for (const [sessionId, order] of Object.entries(value.sessionOrder)) {
            // R3: orders of sessions outside every group are kept as well —
            // they are the "ungrouped" bucket order. Rows that never show up
            // are inert, so retaining them is safe.
            if (typeof sessionId === "string" && Number.isFinite(order)) {
              ws.sessionOrder[sessionId] = order;
            }
          }
        }
        healDuplicateSessionOrder(ws);
        next.workspaces[wsId] = ws;
      }
      pruneEmptyWorkspaces(next);
      return next;
    }

    /**
     * Remove workspace entries that carry no grouping data at all (N5).
     * A workspace is kept as soon as it holds a group, a classification, a
     * bucket order, a collapsed bucket or an auto-expand preference.
     */
    function pruneEmptyWorkspaces(target) {
      const stateRef = target || state;
      if (!stateRef || !stateRef.workspaces || typeof stateRef.workspaces !== "object") return;
      for (const wsId of Object.keys(stateRef.workspaces)) {
        const ws = stateRef.workspaces[wsId];
        if (!ws || typeof ws !== "object") {
          delete stateRef.workspaces[wsId];
          continue;
        }
        if (Array.isArray(ws.groups) && ws.groups.length > 0) continue;
        if (ws.assignments && Object.keys(ws.assignments).length > 0) continue;
        if (ws.sessionOrder && Object.keys(ws.sessionOrder).length > 0) continue;
        if (ws.ungroupedCollapsed === true) continue;
        if (ws.autoExpand !== undefined) continue;
        delete stateRef.workspaces[wsId];
      }
    }

    /**
     * Repair historical values left behind by the old partial-render sorter:
     * sessions hidden behind the native watermark kept their old number, so a
     * group could contain duplicates (0,0 / 5,5 …). Only groups with duplicate
     * values are touched; they are sorted by their previous numbers and
     * renumbered 0..n-1, leaving membership and relative order intact.
     */
    function healDuplicateSessionOrder(ws) {
      const byGroup = new Map();
      for (const sessionId of Object.keys(ws.assignments)) {
        const groupId = ws.assignments[sessionId];
        const members = byGroup.get(groupId);
        if (members) members.push(sessionId);
        else byGroup.set(groupId, [sessionId]);
      }
      const ungrouped = Object.keys(ws.sessionOrder || {}).filter((sessionId) => !ws.assignments[sessionId]);
      if (ungrouped.length > 0) byGroup.set(UNGROUPED, ungrouped);
      for (const members of byGroup.values()) {
        if (members.length < 2) continue;
        const seen = new Set();
        let duplicated = false;
        for (const sessionId of members) {
          const order = ws.sessionOrder[sessionId];
          if (!Number.isFinite(order)) continue;
          if (seen.has(order)) {
            duplicated = true;
            break;
          }
          seen.add(order);
        }
        if (!duplicated) continue;
        const ordered = members.slice().sort((a, b) => {
          const aOrder = ws.sessionOrder[a];
          const bOrder = ws.sessionOrder[b];
          const aHas = Number.isFinite(aOrder);
          const bHas = Number.isFinite(bOrder);
          if (aHas && bHas && aOrder !== bOrder) return aOrder - bOrder;
          if (aHas !== bHas) return aHas ? -1 : 1;
          return members.indexOf(a) - members.indexOf(b);
        });
        ordered.forEach((sessionId, index) => {
          ws.sessionOrder[sessionId] = index;
        });
      }
    }

    function getWorkspace(wsId, create) {
      if (!wsId) return undefined;
      let ws = state.workspaces[wsId];
      if (!ws && create) {
        ws = { groups: [], assignments: {}, sessionOrder: {}, ungroupedCollapsed: false };
        state.workspaces[wsId] = ws;
      }
      return ws;
    }

    function findGroup(ws, groupId) {
      if (!ws || !groupId) return undefined;
      return ws.groups.find((group) => group.id === groupId);
    }

    function sortedChildren(ws, parentId) {
      const parent = parentId ?? null;
      return ws.groups
        .filter((group) => (group.parentId ?? null) === parent)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
    }

    function nextOrder(ws, parentId) {
      const children = sortedChildren(ws, parentId);
      let max = 0;
      for (const child of children) max = Math.max(max, child.order ?? 0);
      return max + 1;
    }

    function collectGroupIds(ws, rootId) {
      const ids = new Set([rootId]);
      let changed = true;
      while (changed) {
        changed = false;
        for (const group of ws.groups) {
          if (group.parentId && ids.has(group.parentId) && !ids.has(group.id)) {
            ids.add(group.id);
            changed = true;
          }
        }
      }
      return ids;
    }

    function uniqueGroupName(ws, parentId, base, excludeId) {
      const names = new Set(
        sortedChildren(ws, parentId)
          .filter((group) => group.id !== excludeId)
          .map((group) => group.name),
      );
      if (!names.has(base)) return base;
      for (let index = 2; index < 1000; index++) {
        const candidate = base + " " + index;
        if (!names.has(candidate)) return candidate;
      }
      return base + " " + Date.now().toString(36);
    }

    // ---------------------------------------------------------------------
    // Undo / redo (R1)
    //
    // History is an in-memory list of workspaces snapshots; it is never
    // persisted and never shared across windows. One entry = one user action:
    // a new group and its rename commit stay in the same unit, and any nested
    // mutation (for example a drop handler that calls moveSession) merges into
    // the unit that is already open.
    // ---------------------------------------------------------------------

    /**
     * Snapshot used for history equality and restore. Workspaces that carry no
     * grouping data are omitted: creating a group and cancelling it must not
     * become an undo unit just because the empty entry was cleaned up.
     */
    function workspacesSignature() {
      try {
        const normalized = {};
        for (const [wsId, ws] of Object.entries(state.workspaces || {})) {
          if (!ws) continue;
          const hasGroups = Array.isArray(ws.groups) && ws.groups.length > 0;
          const hasAssignments = ws.assignments && Object.keys(ws.assignments).length > 0;
          const hasOrders = ws.sessionOrder && Object.keys(ws.sessionOrder).length > 0;
          if (
            !hasGroups &&
            !hasAssignments &&
            !hasOrders &&
            ws.ungroupedCollapsed !== true &&
            ws.autoExpand === undefined
          ) {
            continue;
          }
          normalized[wsId] = ws;
        }
        return JSON.stringify(normalized);
      } catch {
        return "";
      }
    }

    function canUndo() {
      return historyPast.length > 0;
    }

    function canRedo() {
      return historyFuture.length > 0;
    }

    function clearHistory() {
      historyPast = [];
      historyFuture = [];
      txn = null;
    }

    function openHistoryTxn(label) {
      if (replaying) return;
      if (txn) {
        txn.depth += 1;
        return;
      }
      txn = { label, before: workspacesSignature(), depth: 0 };
    }

    function finishHistoryTxn() {
      const current = txn;
      if (!current) return;
      if (current.depth > 0) {
        current.depth -= 1;
        return;
      }
      txn = null;
      if (replaying) return;
      const after = workspacesSignature();
      if (after === current.before) return;
      historyPast.push({ label: current.label, before: current.before, after });
      if (historyPast.length > HISTORY_LIMIT) historyPast.shift();
      historyFuture = [];
    }

    /**
     * Run one user action as a single history unit. A pending "new group" unit
     * (opened by createGroup and closed by commitRename/cancelRename) is closed
     * first so an unrelated action never merges into it.
     */
    function withHistory(label, fn) {
      if (replaying) return fn();
      if (txn) {
        if (txn.label !== PENDING_RENAME_LABEL) return fn();
        finishHistoryTxn();
      }
      openHistoryTxn(label);
      let result;
      try {
        result = fn();
      } finally {
        finishHistoryTxn();
      }
      return result;
    }

    function applyHistorySnapshot(snapshotJson) {
      let workspaces = {};
      try {
        const parsed = JSON.parse(snapshotJson);
        if (parsed && typeof parsed === "object") workspaces = parsed;
      } catch {
        workspaces = {};
      }
      replaying = true;
      try {
        state = {
          version: 1,
          revision: Number.isFinite(state.revision) ? state.revision : 0,
          workspaces,
        };
        // A forced save treats the restored tree as the explicit intent: no
        // stale-adoption branch, and the revision keeps moving forward.
        saveState(true);
      } finally {
        replaying = false;
      }
      txn = null;
      scheduleApply();
    }

    function undo() {
      if (!historyPast.length) {
        toast(t("nothingToUndo"));
        return false;
      }
      const entry = historyPast.pop();
      historyFuture.push(entry);
      applyHistorySnapshot(entry.before);
      toast(t("undoneAction", { action: t(entry.label) }));
      return true;
    }

    function redo() {
      if (!historyFuture.length) {
        toast(t("nothingToRedo"));
        return false;
      }
      const entry = historyFuture.pop();
      historyPast.push(entry);
      applyHistorySnapshot(entry.after);
      toast(t("redoneAction", { action: t(entry.label) }));
      return true;
    }

    /** Clear every group and persist (also reachable from the Console API). */
    function resetAllGroups() {
      withHistory("reset", () => {
        state = emptyState();
        saveState(true);
        scheduleApply();
      });
    }

    function isEditableTarget(target) {
      if (!target || typeof target !== "object") return false;
      const tag = String(target.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "OPTION") return true;
      if (target.isContentEditable === true) return true;
      try {
        if (
          typeof target.closest === "function" &&
          target.closest(
            "[contenteditable=''], [contenteditable='true'], [contenteditable='plaintext-only'], .cm-editor, .ProseMirror",
          )
        ) {
          return true;
        }
      } catch {
        /* optional */
      }
      return false;
    }

    /** Undo/redo keyboard handling; exported so tests can drive it directly. */
    function handleHistoryKey(event) {
      if (!event || event.defaultPrevented || event.isComposing) return false;
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return false;
      if (isEditableTarget(event.target)) return false;
      const key = String(event.key || "").toLowerCase();
      const wantsUndo = key === "z" && event.shiftKey !== true;
      const wantsRedo = (key === "z" && event.shiftKey === true) || key === "y";
      if (!wantsUndo && !wantsRedo) return false;
      const handled = wantsUndo ? undo() : redo();
      if (handled) {
        if (typeof event.preventDefault === "function") event.preventDefault();
        if (typeof event.stopPropagation === "function") event.stopPropagation();
      }
      return handled;
    }

    function installHistoryShortcuts() {
      // Bind in the bubble phase on `window`, after the platform's own
      // shortcuts: an editor that already consumed Ctrl+Z sets
      // defaultPrevented, and we leave its history alone.
      try {
        if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
        const listener = (event) => {
          if (disposed) return;
          handleHistoryKey(event);
        };
        window.addEventListener("keydown", listener, false);
        historyShortcutDisposer = () => {
          try {
            window.removeEventListener("keydown", listener, false);
          } catch {
            /* ignore */
          }
        };
      } catch {
        /* non-browser environment */
      }
    }

    // ---------------------------------------------------------------------
    // Section discovery and decoration
    // ---------------------------------------------------------------------

    function workspaceHeaders() {
      return Array.from(document.querySelectorAll('[data-row-key^="workspace:"]'));
    }

    function headerWorkspaceId(header) {
      const key = header.getAttribute("data-row-key") || "";
      return key.startsWith("workspace:") ? key.slice("workspace:".length) : "";
    }

    function sessionIdOf(row) {
      const key = row.getAttribute("data-row-key") || "";
      return key.startsWith("session:") ? key.slice("session:".length) : "";
    }

    /**
     * Official rows are wrapped by a HoverCard/Tooltip span, so the flex item
     * that carries `order` is the wrapper, while padding and row semantics
     * stay on the row itself. When a row is a direct child, it is its own
     * wrapper.
     */
    function wrapperOf(row) {
      const parent = row.parentElement;
      if (!parent) return row;
      if (parent.hasAttribute("data-dsh-st-section")) return row;
      return parent;
    }

    /**
     * The Workspace section a row belongs to: the wrapper's parent, i.e. the
     * element whose parent is the `role="tree"` list (or the nested
     * `role="group"` container).
     */
    function sectionForElement(element) {
      let node = element.parentElement;
      if (!node) return null;
      for (let depth = 0; node && depth < 6; depth++) {
        const parent = node.parentElement;
        if (!parent) return node;
        const role = parent.getAttribute("role");
        if (role === "tree" || role === "group") return node;
        node = parent;
      }
      return element.parentElement?.parentElement || element.parentElement;
    }

    function sectionForHeader(header) {
      return sectionForElement(header);
    }

    function headerInSection(section) {
      return section.querySelector('[data-row-key^="workspace:"]');
    }

    function sessionRowsInSection(section) {
      return Array.from(section.querySelectorAll('[data-row-key^="session:"]')).filter(
        (row) => sectionForElement(row) === section,
      );
    }

    function overflowInSection(section) {
      return Array.from(section.querySelectorAll('[data-row-key^="overflow:"]')).find(
        (row) => sectionForElement(row) === section,
      );
    }

    function findSectionByWorkspace(wsId) {
      for (const [section, ui] of sectionUis) {
        if (ui.wsId === wsId && section.isConnected) return section;
      }
      for (const header of workspaceHeaders()) {
        if (headerWorkspaceId(header) === wsId) return sectionForHeader(header);
      }
      return null;
    }

    function ensureSectionUi(section, wsId) {
      let ui = sectionUis.get(section);
      const header = headerInSection(section);
      if (ui && (!section.contains(ui.container) || ui.header !== header)) {
        for (const unsubscribe of ui.listeners) {
          try {
            unsubscribe();
          } catch {
            /* ignore */
          }
        }
        ui.container.remove();
        ui = undefined;
      }
      if (ui) {
        ui.wsId = wsId;
        return ui;
      }
      if (!section.hasAttribute("data-dsh-st-section")) {
        section.setAttribute("data-dsh-st-section", "");
      }
      section.setAttribute("data-dsh-st-ws", wsId);

      const container = document.createElement("div");
      container.setAttribute("data-dsh-st-container", "");
      container.className = "dsh-st-groups";
      section.append(container);

      ui = { wsId, section, header, container, headers: new Map(), listeners: [], tempDropEl: null, newGroupButton: null };
      sectionUis.set(section, ui);
      installWorkspaceDropTarget(ui);
      return ui;
    }

    function installWorkspaceDropTarget(ui) {
      const header = headerInSection(ui.section);
      if (!header) return;
      const hasGroup = (event) => {
        try {
          return Array.from(event.dataTransfer?.types || []).includes(GROUP_MIME);
        } catch {
          return false;
        }
      };
      const over = (event) => {
        if (!hasGroup(event)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        header.classList.add("dsh-st-drop");
      };
      const leave = (event) => {
        if (!hasGroup(event)) return;
        header.classList.remove("dsh-st-drop");
      };
      const drop = (event) => {
        if (!hasGroup(event)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        header.classList.remove("dsh-st-drop");
        try {
          const payload = JSON.parse(event.dataTransfer.getData(GROUP_MIME) || "{}");
          if (!payload || typeof payload !== "object" || !payload.groupId) {
            toast(t("unsupportedDrop"));
          } else if (payload.workspaceId !== ui.wsId) {
            toast(t("groupCrossWorkspace"));
          } else {
            moveGroup(ui.wsId, payload.groupId, null);
          }
        } catch {
          toast(t("unsupportedDrop"));
        }
      };
      header.addEventListener("dragover", over, true);
      header.addEventListener("dragleave", leave, true);
      header.addEventListener("drop", drop, true);
      ui.listeners.push(() => {
        header.removeEventListener("dragover", over, true);
        header.removeEventListener("dragleave", leave, true);
        header.removeEventListener("drop", drop, true);
      });

      // R3: dragging a session over the workspace background targets the
      // "ungrouped" bucket. Rows and group headers keep their own handlers so
      // the official in-row reorder and the grouping drop stay untouched.
      const isSessionDrag = (event) => {
        try {
          const types = Array.from(event.dataTransfer?.types || []);
          // Session rows publish `text/plain = sessionId`. Rich text / URLs /
          // files also carry text/plain, so exclude them to avoid showing the
          // "ungrouped" drop target for unrelated gestures.
          if (types.includes(GROUP_MIME)) return false;
          if (types.includes(SESSION_MIME)) return true;
          if (types.includes("text/html") || types.includes("text/uri-list") || types.includes("Files")) return false;
          return types.includes("text/plain");
        } catch {
          return false;
        }
      };
      const ownsEvent = (event) => {
        const target = event.target;
        if (!target || typeof target.closest !== "function") return true;
        if (target.closest('[data-row-key^="session:"]')) return false;
        if (target.closest(".dsh-st-group")) return false;
        if (target.closest("[data-dsh-st-temp-drop]")) return false;
        return true;
      };
      const sectionOver = (event) => {
        if (!isSessionDrag(event) || !ownsEvent(event)) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        showUngroupedDropTarget(ui);
      };
      const sectionLeave = (event) => {
        if (!isSessionDrag(event)) return;
        if (event.relatedTarget && typeof ui.section.contains === "function" && ui.section.contains(event.relatedTarget)) return;
        hideUngroupedDropTarget(ui);
      };
      const sectionDrop = (event) => {
        if (!isSessionDrag(event) || !ownsEvent(event)) return;
        event.preventDefault();
        event.stopPropagation();
        hideUngroupedDropTarget(ui);
        const sessionId = event.dataTransfer.getData("text/plain");
        if (!sessionId || !sessionId.startsWith("session-")) {
          toast(t("unsupportedDrop"));
          return;
        }
        const sessionWorkspace = workspaceForSession(sessionId);
        if (sessionWorkspace && sessionWorkspace !== ui.wsId) {
          toast(t("sessionCrossWorkspace"));
          return;
        }
        moveSession(ui.wsId, sessionId, null);
      };
      const dragEnd = () => {
        dragSessionState = null;
        for (const marked of Array.from(ui.section.querySelectorAll?.(".dsh-st-insert-before, .dsh-st-insert-after") || [])) {
          marked.classList.remove("dsh-st-insert-before");
          marked.classList.remove("dsh-st-insert-after");
        }
        hideUngroupedDropTarget(ui);
      };
      ui.section.addEventListener("dragover", sectionOver, false);
      ui.section.addEventListener("dragleave", sectionLeave, false);
      ui.section.addEventListener("drop", sectionDrop, false);
      const unbindWindow = onWindowEvent("dragend", dragEnd, true);
      ui.listeners.push(() => {
        ui.section.removeEventListener("dragover", sectionOver, false);
        ui.section.removeEventListener("dragleave", sectionLeave, false);
        ui.section.removeEventListener("drop", sectionDrop, false);
        unbindWindow();
        hideUngroupedDropTarget(ui);
      });
    }

    /** Attach a window listener; returns a disposer that is safe in tests. */
    function onWindowEvent(type, handler, capture) {
      try {
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
          window.addEventListener(type, handler, capture === true);
          return () => {
            try {
              window.removeEventListener(type, handler, capture === true);
            } catch {
              /* ignore */
            }
          };
        }
      } catch {
        /* non-browser environment */
      }
      return () => {};
    }

    /**
     * While a session is dragged over the workspace background, show the
     * "ungrouped" bucket as a drop target. The real header is highlighted when
     * it is already rendered; otherwise a temporary row is appended.
     */
    function showUngroupedDropTarget(ui) {
      if (!ui || !ui.section || !ui.section.isConnected) return null;
      const existing = ui.headers.get(UNGROUPED);
      if (existing && existing.isConnected && ui.container.contains(existing)) {
        existing.classList.add("dsh-st-drop");
        ui.tempDropEl = existing;
        return existing;
      }
      if (ui.tempDropEl && ui.container.contains(ui.tempDropEl)) return ui.tempDropEl;
      const header = createGroupHeader(ui.wsId, { id: UNGROUPED, name: t("ungrouped") }, true);
      header.dataset.dshStTempDrop = "1";
      header.style.order = String(OVERFLOW_ORDER - 1);
      header.classList.add("dsh-st-drop");
      ui.container.append(header);
      ui.tempDropEl = header;
      return header;
    }

    function hideUngroupedDropTarget(ui) {
      if (!ui) return;
      const element = ui.tempDropEl;
      ui.tempDropEl = null;
      if (!element) return;
      element.classList.remove("dsh-st-drop");
      if (element.dataset.dshStTempDrop === "1") element.remove();
    }

    function resetRow(row) {
      const wrapper = wrapperOf(row);
      wrapper.classList.remove("dsh-st-hidden");
      wrapper.style.removeProperty("order");
      delete wrapper.dataset.dshStHidden;
      row.classList.remove("dsh-st-hidden");
      row.style.removeProperty("order");
      row.style.removeProperty("--dsh-st-indent");
      delete row.dataset.dshStDepth;
      delete row.dataset.dshStHidden;
    }

    function resetSection(ui) {
      if (ui.container.childElementCount > 0) ui.container.replaceChildren();
      ui.headers.clear();
      ui.tempDropEl = null;
      ui.container.style.display = "none";
      for (const row of sessionRowsInSection(ui.section)) resetRow(row);
      const overflow = overflowInSection(ui.section);
      if (overflow) resetRow(overflow);
    }

    // ---------------------------------------------------------------------
    // Group tree plan
    // ---------------------------------------------------------------------

    function sessionOrderOf(ws, sessionId, fallback) {
      const order = ws && ws.sessionOrder ? ws.sessionOrder[sessionId] : undefined;
      return Number.isFinite(order) ? order : fallback;
    }

    function buildPlan(ws, rows) {
      const groups = ws ? ws.groups : [];
      const assignments = ws ? ws.assignments : {};
      const rowIds = rows.map(sessionIdOf);
      const groupIds = new Set(groups.map((group) => group.id));
      const byParent = new Map();
      for (const group of groups) {
        const parentId = group.parentId && groupIds.has(group.parentId) ? group.parentId : null;
        const list = byParent.get(parentId) || [];
        list.push(group);
        byParent.set(parentId, list);
      }
      for (const list of byParent.values()) {
        list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
      }
      const directCount = new Map();
      for (const id of rowIds) {
        const groupId = assignments[id];
        if (groupId && groupIds.has(groupId)) directCount.set(groupId, (directCount.get(groupId) || 0) + 1);
      }
      const totals = new Map();
      const totalOf = (groupId) => {
        if (totals.has(groupId)) return totals.get(groupId);
        let total = directCount.get(groupId) || 0;
        for (const child of byParent.get(groupId) || []) total += totalOf(child.id);
        totals.set(groupId, total);
        return total;
      };

      const plan = [];
      const seen = new Set();
      const walk = (parentId, depth) => {
        const siblings = byParent.get(parentId) || [];
        for (let position = 0; position < siblings.length; position++) {
          const group = siblings[position];
          plan.push({
            type: "group",
            group,
            depth,
            collapsed: group.collapsed === true,
            count: totalOf(group.id),
            virtual: false,
            posinset: position + 1,
            setsize: siblings.length,
          });
          if (group.collapsed === true) continue;
          walk(group.id, depth + 1);
          const members = [];
          for (let index = 0; index < rows.length; index++) {
            if (assignments[rowIds[index]] !== group.id) continue;
            members.push({ row: rows[index], id: rowIds[index], index });
          }
          members.sort(
            (a, b) => sessionOrderOf(ws, a.id, a.index) - sessionOrderOf(ws, b.id, b.index) || a.index - b.index,
          );
          for (const member of members) {
            plan.push({ type: "session", row: member.row, id: member.id, depth: depth + 1 });
            seen.add(member.id);
          }
        }
      };
      walk(null, 0);

      const ungroupedMembers = [];
      for (let index = 0; index < rows.length; index++) {
        const groupId = assignments[rowIds[index]];
        if (groupId && groupIds.has(groupId)) continue;
        ungroupedMembers.push({ row: rows[index], id: rowIds[index], index });
      }
      ungroupedMembers.sort(
        (a, b) => sessionOrderOf(ws, a.id, a.index) - sessionOrderOf(ws, b.id, b.index) || a.index - b.index,
      );
      const ungroupedCollapsed = ws ? ws.ungroupedCollapsed === true : false;
      // R3: an empty bucket is not a row. The virtual "ungrouped" header only
      // exists while it holds sessions (or while a session is dragged over the
      // workspace as a drop target).
      if (ungroupedMembers.length > 0) {
        const topLevelGroups = (byParent.get(null) || []).length;
        plan.push({
          type: "group",
          group: { id: UNGROUPED, name: t("ungrouped") },
          depth: 0,
          collapsed: ungroupedCollapsed,
          count: ungroupedMembers.length,
          virtual: true,
          posinset: topLevelGroups + 1,
          setsize: topLevelGroups + 1,
        });
        if (!ungroupedCollapsed) {
          for (const member of ungroupedMembers) {
            plan.push({ type: "session", row: member.row, id: member.id, depth: 1 });
            seen.add(member.id);
          }
        }
      }

      return { plan, seen };
    }

    function ensureGroupHeader(ui, wsId, item) {
      const group = item.group;
      let header = ui.headers.get(group.id);
      if (header && !ui.container.contains(header)) {
        ui.headers.delete(group.id);
        header = undefined;
      }
      if (!header) {
        header = createGroupHeader(wsId, group, item.virtual);
        ui.headers.set(group.id, header);
        ui.container.append(header);
      }

      header.style.order = String(item.order);
      header.dataset.dshStGroup = group.id;
      header.dataset.dshStWs = wsId;
      header.dataset.dshStVirtual = item.virtual ? "1" : "0";
      header.dataset.dshStParent = group.parentId || "";
      header.style.setProperty("--dsh-st-indent", INDENT_BASE + item.depth * INDENT_STEP + "px");
      header.setAttribute("aria-expanded", item.collapsed ? "false" : "true");
      // R6: optional appearance; R14: empty groups look different.
      if (group.color) header.dataset.dshStColor = group.color;
      else delete header.dataset.dshStColor;
      if (group.icon) header.dataset.dshStIcon = group.icon;
      else delete header.dataset.dshStIcon;
      const folderEl = header.querySelector(".dsh-st-folder");
      if (folderEl) {
        const iconName = GROUP_ICONS.includes(group.icon) ? group.icon : "folder";
        if (folderEl.dataset.dshStIcon !== iconName) {
          folderEl.innerHTML = ICONS[iconName] || ICONS.folder;
          folderEl.dataset.dshStIcon = iconName;
        }
      }
      header.classList.toggle("dsh-st-empty", item.count === 0);
      // R8: real tree semantics for screen readers.
      header.setAttribute("aria-level", String(item.depth + 1));
      if (Number.isFinite(item.posinset)) header.setAttribute("aria-posinset", String(item.posinset));
      if (Number.isFinite(item.setsize)) header.setAttribute("aria-setsize", String(item.setsize));
      // Roving tabindex: one tab stop per workspace tree.
      header.tabIndex = ui.activeRoving === group.id ? 0 : -1;
      header.title = item.count === 0 ? group.name + " · " + t("emptyGroup") : group.name;

      const countEl = header.querySelector(".dsh-st-count");
      if (countEl && countEl.textContent !== String(item.count)) countEl.textContent = String(item.count);

      const nameEl = header.querySelector(".dsh-st-name");
      const isEditing = editing && editing.wsId === wsId && editing.groupId === group.id;
      if (nameEl) {
        if (isEditing) {
          header.classList.add("dsh-st-editing");
          renderRenameInput(header, nameEl, editing);
        } else {
          header.classList.remove("dsh-st-editing");
          const input = nameEl.querySelector("input");
          if (input) input.remove();
          if (nameEl.textContent !== group.name) nameEl.textContent = group.name;
        }
      }

      const actions = header.querySelector(".dsh-st-actions");
      if (actions) actions.style.display = item.virtual ? "none" : "";
      header.__dshStUi = ui;
      return header;
    }

    /** Group headers of a section in visual order (CSS `order`, not DOM order). */
    function groupHeadersInSection(ui) {
      if (!ui || !ui.container) return [];
      const headers = [];
      for (const child of Array.from(ui.container.children || [])) {
        if (!child || !child.classList || typeof child.classList.contains !== "function") continue;
        if (!child.classList.contains("dsh-st-group")) continue;
        if (child.classList.contains("dsh-st-hidden")) continue;
        headers.push(child);
      }
      headers.sort((a, b) => (Number(a.style && a.style.order) || 0) - (Number(b.style && b.style.order) || 0));
      return headers;
    }

    function sectionUiForHeader(header) {
      if (header && header.__dshStUi) return header.__dshStUi;
      const section = header ? sectionForElement(header) : null;
      return section ? sectionUis.get(section) : undefined;
    }

    function focusGroupHeader(wsId, header) {
      if (!header) return false;
      const ui = sectionUiForHeader(header);
      const groupId = header.dataset ? header.dataset.dshStGroup : undefined;
      if (ui && groupId) {
        rovingFocus = { wsId, groupId };
        ui.activeRoving = groupId;
        for (const sibling of groupHeadersInSection(ui)) sibling.tabIndex = sibling === header ? 0 : -1;
      }
      if (typeof header.focus === "function") header.focus();
      return true;
    }

    /** Arrow/Home/End navigation over the group tree (R8). */
    function handleGroupTreeKey(wsId, groupId, key) {
      const section = findSectionByWorkspace(wsId);
      const ui = section ? sectionUis.get(section) : undefined;
      if (!ui) return false;
      const headers = groupHeadersInSection(ui);
      if (!headers.length) return false;
      const current = headers.find((header) => header.dataset.dshStGroup === groupId);
      const index = current ? headers.indexOf(current) : -1;
      if (key === "ArrowDown") {
        return index >= 0 && index + 1 < headers.length ? focusGroupHeader(wsId, headers[index + 1]) : false;
      }
      if (key === "ArrowUp") return index > 0 ? focusGroupHeader(wsId, headers[index - 1]) : false;
      if (key === "Home") return focusGroupHeader(wsId, headers[0]);
      if (key === "End") return focusGroupHeader(wsId, headers[headers.length - 1]);
      const ws = getWorkspace(wsId, false);
      const isVirtual = groupId === UNGROUPED;
      const group = isVirtual ? undefined : findGroup(ws, groupId);
      if (key === "ArrowRight") {
        if (isVirtual) {
          if (ws && ws.ungroupedCollapsed) {
            toggleGroup(wsId, UNGROUPED);
            return true;
          }
          return false;
        }
        if (!group) return false;
        if (group.collapsed) {
          toggleGroup(wsId, groupId);
          return true;
        }
        const child = headers.slice(index + 1).find((header) => header.dataset.dshStParent === groupId);
        return child ? focusGroupHeader(wsId, child) : false;
      }
      if (key === "ArrowLeft") {
        if (isVirtual) {
          if (ws && !ws.ungroupedCollapsed) {
            toggleGroup(wsId, UNGROUPED);
            return true;
          }
          return false;
        }
        if (!group) return false;
        if (!group.collapsed) {
          const hasChildren = ws.groups.some((candidate) => candidate.parentId === groupId);
          const hasSessions = Object.values(ws.assignments).some((assigned) => assigned === groupId);
          if (hasChildren || hasSessions) {
            toggleGroup(wsId, groupId);
            return true;
          }
        }
        if (!group.parentId) return false;
        const parentHeader = headers.find((header) => header.dataset.dshStGroup === group.parentId);
        return parentHeader ? focusGroupHeader(wsId, parentHeader) : false;
      }
      return false;
    }

    function createNewGroupButton(wsId) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "dsh-st-newgroup";
      button.setAttribute("data-dsh-st-new-group", "1");
      button.style.order = String(OVERFLOW_ORDER - 2);
      button.textContent = "+ " + t("newGroupHint");
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        createGroup(wsId, null);
      });
      return button;
    }

    function createGroupHeader(wsId, group, virtual) {
      const header = document.createElement("div");
      header.className = "dsh-st-group";
      header.setAttribute("role", "treeitem");
      header.tabIndex = 0;
      header.innerHTML =
        '<span class="dsh-st-chevron" aria-hidden="true">' +
        ICONS.chevron +
        "</span>" +
        '<span class="dsh-st-folder" aria-hidden="true">' +
        ICONS.folder +
        "</span>" +
        '<span class="dsh-st-name"></span>' +
        '<span class="dsh-st-count"></span>' +
        '<span class="dsh-st-actions">' +
        '<button type="button" class="dsh-st-action" data-action="subgroup" title="' +
        escapeAttr(t("newSubgroup")) +
        '" aria-label="' +
        escapeAttr(t("newSubgroup")) +
        '">' +
        ICONS.plus +
        "</button>" +
        '<button type="button" class="dsh-st-action" data-action="rename" title="' +
        escapeAttr(t("rename")) +
        '" aria-label="' +
        escapeAttr(t("rename")) +
        '">' +
        ICONS.pencil +
        "</button>" +
        '<button type="button" class="dsh-st-action dsh-st-danger" data-action="delete" title="' +
        escapeAttr(t("deleteGroup")) +
        '" aria-label="' +
        escapeAttr(t("deleteGroup")) +
        '">' +
        ICONS.trash +
        "</button>" +
        "</span>";

      let clickTimer = null;
      const clearClickTimer = () => {
        if (clickTimer !== null) {
          clearTimeout(clickTimer);
          clickTimer = null;
        }
      };
      header.addEventListener("click", (event) => {
        if (Date.now() < suppressClickUntil) return;
        if (event.target.closest("button, input")) return;
        if (virtual) {
          // The virtual "ungrouped" row has no rename gesture; toggle at once.
          toggleGroup(wsId, UNGROUPED);
          return;
        }
        // A double click fires two `click` events before `dblclick`; toggle
        // after a short delay so the rename gesture does not also collapse
        // and re-expand the group.
        if (typeof event.detail === "number" && event.detail > 1) {
          clearClickTimer();
          return;
        }
        clearClickTimer();
        clickTimer = setTimeout(() => {
          clickTimer = null;
          if (disposed || !header.isConnected) return;
          toggleGroup(wsId, group.id);
        }, 200);
      });
      header.addEventListener("dblclick", (event) => {
        clearClickTimer();
        if (virtual || event.target.closest("button, input")) return;
        beginRename(wsId, group.id, false);
      });
      header.addEventListener("keydown", (event) => {
        if (event.target !== header) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (virtual) toggleGroup(wsId, UNGROUPED);
          else toggleGroup(wsId, group.id);
        } else if (event.key === "F2" && !virtual) {
          event.preventDefault();
          beginRename(wsId, group.id, false);
        } else if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
          // Keyboard equivalent of the group context menu (R8/R11).
          event.preventDefault();
          const rect = typeof header.getBoundingClientRect === "function" ? header.getBoundingClientRect() : null;
          const x = rect ? rect.left + 8 : 0;
          const y = rect ? rect.bottom : 0;
          if (virtual) openUngroupedMiniMenu(wsId, x, y);
          else openGroupMiniMenu(wsId, group.id, x, y);
        } else if (handleGroupTreeKey(wsId, group.id, event.key)) {
          event.preventDefault();
        }
      });
      // Roving tabindex bookkeeping (R8): the focused header becomes the tab stop.
      header.addEventListener("focus", () => {
        rovingFocus = { wsId, groupId: group.id };
        const owner = header.__dshStUi;
        if (!owner) return;
        owner.activeRoving = group.id;
        for (const sibling of groupHeadersInSection(owner)) {
          sibling.tabIndex = sibling === header ? 0 : -1;
        }
      });
      // R10: long press opens the same menu on touch devices.
      let pressTimer = null;
      let pressPoint = null;
      const clearPress = () => {
        if (pressTimer !== null) {
          clearTimeout(pressTimer);
          pressTimer = null;
        }
        pressPoint = null;
      };
      header.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse") return;
        if (event.target && typeof event.target.closest === "function" && event.target.closest("button, input")) return;
        clearPress();
        pressPoint = { x: event.clientX, y: event.clientY };
        pressTimer = setTimeout(() => {
          pressTimer = null;
          const point = pressPoint || { x: 0, y: 0 };
          suppressClickUntil = Date.now() + 600;
          if (virtual) openUngroupedMiniMenu(wsId, point.x, point.y);
          else openGroupMiniMenu(wsId, group.id, point.x, point.y);
        }, LONG_PRESS_MS);
      });
      header.addEventListener("pointermove", (event) => {
        if (pressTimer === null || !pressPoint) return;
        if (Math.abs(event.clientX - pressPoint.x) > 6 || Math.abs(event.clientY - pressPoint.y) > 6) clearPress();
      });
      header.addEventListener("pointerup", clearPress);
      header.addEventListener("pointercancel", clearPress);
      header.addEventListener("pointerleave", clearPress);

      header.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        event.stopPropagation();
        // The action buttons are the primary surface; right-click toggles the
        // same actions via the small menu anchored at the pointer. The virtual
        // "ungrouped" row has no buttons, so its menu is the only entry (R3).
        if (virtual) openUngroupedMiniMenu(wsId, event.clientX, event.clientY);
        else openGroupMiniMenu(wsId, group.id, event.clientX, event.clientY);
      });

      const actions = header.querySelector(".dsh-st-actions");
      if (actions) {
        actions.addEventListener("click", (event) => {
          const button = event.target.closest("button[data-action]");
          if (!button) return;
          event.stopPropagation();
          if (button.dataset.action === "subgroup") createGroup(wsId, group.id);
          else if (button.dataset.action === "rename") beginRename(wsId, group.id, false);
          else if (button.dataset.action === "delete") confirmDeleteGroup(wsId, group.id);
        });
      }

      if (!virtual) {
        header.draggable = true;
        header.addEventListener("dragstart", (event) => {
          if (editing && editing.groupId === group.id) {
            event.preventDefault();
            return;
          }
          event.stopPropagation();
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData(GROUP_MIME, JSON.stringify({ workspaceId: wsId, groupId: group.id }));
          event.dataTransfer.setData("text/plain", "dsh-session-tree-group:" + group.id);
        });
      }

      header.addEventListener("dragover", (event) => {
        let types = [];
        try {
          types = Array.from(event.dataTransfer?.types || []);
        } catch {
          return;
        }
        const isGroup = types.includes(GROUP_MIME);
        const isSession = types.includes("text/plain");
        if (!isGroup && !isSession) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
        header.classList.add("dsh-st-drop");
      });
      header.addEventListener("dragleave", (event) => {
        if (event.relatedTarget && header.contains(event.relatedTarget)) return;
        header.classList.remove("dsh-st-drop");
      });
      header.addEventListener("drop", (event) => {
        let types = [];
        try {
          types = Array.from(event.dataTransfer?.types || []);
        } catch {
          return;
        }
        const isGroup = types.includes(GROUP_MIME);
        const isSession = types.includes("text/plain");
        if (!isGroup && !isSession) return;
        event.preventDefault();
        event.stopPropagation();
        header.classList.remove("dsh-st-drop");
        if (isGroup) {
          let payload = null;
          try {
            payload = JSON.parse(event.dataTransfer.getData(GROUP_MIME) || "{}");
          } catch {
            payload = null;
          }
          if (!payload || typeof payload !== "object" || !payload.groupId) {
            toast(t("unsupportedDrop"));
            return;
          }
          if (payload.workspaceId !== wsId) {
            toast(t("groupCrossWorkspace"));
            return;
          }
          if (!virtual) moveGroup(wsId, payload.groupId, group.id);
          return;
        }
        const sessionId = event.dataTransfer.getData("text/plain");
        if (!sessionId || !sessionId.startsWith("session-")) {
          toast(t("unsupportedDrop"));
          return;
        }
        const sessionWorkspace = workspaceForSession(sessionId);
        if (sessionWorkspace && sessionWorkspace !== wsId) {
          toast(t("sessionCrossWorkspace"));
          return;
        }
        if (virtual) moveSession(wsId, sessionId, null);
        else moveSession(wsId, sessionId, group.id);
      });

      return header;
    }

    function installSessionRowDrag(row, wsId) {
      if (!row || typeof row.addEventListener !== "function") return;
      if (sessionDragBound.has(row)) return;
      sessionDragBound.add(row);
      const sessionId = sessionIdOf(row);
      if (!sessionId) return;
      const clearIndicator = () => {
        row.classList.remove("dsh-st-insert-before");
        row.classList.remove("dsh-st-insert-after");
      };
      row.addEventListener("dragstart", () => {
        if (editing && editing.wsId === wsId) return;
        // Do not preventDefault and do not stop propagation: the official row
        // handler still publishes `text/plain = sessionId`. Our own MIME only
        // tells the row drop handlers which gesture this is.
        dragSessionState = { wsId, sessionId };
      });
      row.addEventListener("dragstart", (event) => {
        try {
          if (event && event.dataTransfer) {
            event.dataTransfer.setData(SESSION_MIME, JSON.stringify({ workspaceId: wsId, sessionId }));
          }
        } catch {
          /* some environments expose a read-only DataTransfer */
        }
      });
      row.addEventListener("dragover", (event) => {
        const source = dragSessionState;
        if (!source || source.wsId !== wsId || source.sessionId === sessionId) return;
        let types = [];
        try {
          types = Array.from(event.dataTransfer?.types || []);
        } catch {
          return;
        }
        if (!types.includes(SESSION_MIME)) return;
        const ws = getWorkspace(wsId, false);
        if (!ws) return;
        const targetBucket = groupIdOf(ws, sessionId) ?? UNGROUPED;
        const sourceBucket = groupIdOf(ws, source.sessionId) ?? UNGROUPED;
        // Reordering is in-group only; other groups / workspaces keep the
        // existing grouping drop targets.
        if (targetBucket !== sourceBucket) return;
        const rect = typeof row.getBoundingClientRect === "function" ? row.getBoundingClientRect() : null;
        let after = true;
        if (rect && typeof event.clientY === "number" && rect.height > 0) {
          after = event.clientY > rect.top + rect.height / 2;
        }
        clearIndicator();
        row.classList.add(after ? "dsh-st-insert-after" : "dsh-st-insert-before");
        row.dataset.dshStInsertAfter = after ? "1" : "0";
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      });
      row.addEventListener("dragleave", clearIndicator);
      row.addEventListener("drop", (event) => {
        const source = dragSessionState;
        const after = row.dataset.dshStInsertAfter !== "0";
        clearIndicator();
        delete row.dataset.dshStInsertAfter;
        if (!source || source.wsId !== wsId || source.sessionId === sessionId) return;
        const ws = getWorkspace(wsId, false);
        if (!ws) return;
        const targetBucket = groupIdOf(ws, sessionId) ?? UNGROUPED;
        const sourceBucket = groupIdOf(ws, source.sessionId) ?? UNGROUPED;
        if (targetBucket !== sourceBucket) return;
        event.preventDefault();
        event.stopPropagation();
        dragSessionState = null;
        reorderSessionTo(wsId, source.sessionId, sessionId, after);
      });
      row.addEventListener("dragend", () => {
        clearIndicator();
        delete row.dataset.dshStInsertAfter;
        dragSessionState = null;
      });
    }

    /**
     * Move `sourceId` next to `targetId` inside their shared bucket and
     * renumber the whole bucket 0..n-1 (R2, relies on the B1 full-membership
     * ordering so hidden sessions never keep stale duplicates).
     */
    function reorderSessionTo(wsId, sourceId, targetId, after) {
      const ws = getWorkspace(wsId, false);
      if (!ws || sourceId === targetId) return false;
      const groupId = groupIdOf(ws, targetId) ?? UNGROUPED;
      return withHistory("orderSessions", () => {
        const members = orderedGroupMembers(wsId, groupId).filter((id) => id !== sourceId);
        let index = members.indexOf(targetId);
        if (index < 0) return false;
        if (after) index += 1;
        members.splice(index, 0, sourceId);
        ws.sessionOrder = ws.sessionOrder || {};
        members.forEach((id, position) => {
          ws.sessionOrder[id] = position;
        });
        saveState();
        scheduleApply();
        toast(t("sessionOrderChanged"));
        return true;
      });
    }

    function renderRenameInput(header, nameEl, draft) {

      let input = nameEl.querySelector("input");
      if (!input) {
        nameEl.textContent = "";
        input = document.createElement("input");
        input.className = "dsh-st-input";
        input.type = "text";
        input.maxLength = 80;
        input.value = draft.draft;
        input.setAttribute("aria-label", t("nameLabel"));
        input.addEventListener("input", () => {
          draft.draft = input.value;
        });
        input.addEventListener("click", (event) => event.stopPropagation());
        input.addEventListener("dblclick", (event) => event.stopPropagation());
        input.addEventListener("keydown", (event) => {
          event.stopPropagation();
          if (event.key === "Enter") {
            event.preventDefault();
            commitRename();
          } else if (event.key === "Escape") {
            event.preventDefault();
            cancelRename();
          }
        });
        input.addEventListener("blur", () => {
          // Only Enter commits: a click elsewhere must not rename (or create)
          // a group silently. Treat blur as cancel instead.
          if (editing === draft) cancelRename();
        });
        nameEl.append(input);
        requestAnimationFrame(() => {
          if (input.isConnected) {
            input.focus();
            input.select();
          }
        });
      } else if (input.value !== draft.draft) {
        input.value = draft.draft;
      }
    }

    function escapeAttr(value) {
      return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    }

    // ---------------------------------------------------------------------
    // Apply layout
    // ---------------------------------------------------------------------

    function scheduleApply() {
      if (disposed || scheduled) return;
      scheduled = true;
      const run = () => {
        scheduled = false;
        applyNow();
      };
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
      else setTimeout(run, 16);
    }

    function applyNow() {
      if (disposed) return;
      if (applying) {
        // A mutation arrived while the previous pass was still applying. Do
        // not drop it: run one more pass after the current one settles.
        applyQueued = true;
        return;
      }
      applying = true;
      try {
        attachObserverTarget();
        const live = new Set();
        for (const header of workspaceHeaders()) {
          const section = sectionForHeader(header);
          if (!section) continue;
          const wsId = headerWorkspaceId(header);
          if (!wsId) continue;
          live.add(section);
          decorateSection(header, section, wsId);
        }
        for (const [section, ui] of Array.from(sectionUis.entries())) {
          if (live.has(section) && section.isConnected) continue;
          disposeSectionUi(section, ui);
        }
        if (editing) {
          const ui = sectionUis.get(document.querySelector('[data-dsh-st-ws="' + cssEscape(editing.wsId) + '"]'));
          const header = ui && ui.headers.get(editing.groupId);
          if (!header || !header.isConnected) editing = null;
        }
      } finally {
        applying = false;
        if (applyQueued) {
          applyQueued = false;
          scheduleApply();
        }
      }
    }

    function decorateSection(header, section, wsId) {
      const expanded = header.getAttribute("aria-expanded") !== "false";
      const rows = sessionRowsInSection(section);
      const ui = ensureSectionUi(section, wsId);
      const ws = getWorkspace(wsId, false);
      const hasGroups = !!ws && ws.groups.length > 0;
      const headerWrapper = wrapperOf(header);

      headerWrapper.style.order = "0";
      for (const child of Array.from(section.children)) {
        if (child === headerWrapper || child === ui.container) continue;
        if (child.getAttribute("role") === "group") {
          child.style.order = "1";
          continue;
        }
        if (child.querySelector?.('[data-row-key^="overflow:"]')) {
          child.style.order = String(OVERFLOW_ORDER);
          continue;
        }
        if (child.querySelector?.('[data-row-key^="session:"]')) continue;
        child.style.order = "5";
      }

      if (!expanded) {
        resetSection(ui);
        return;
      }

      ui.container.style.display = "contents";

      if (!hasGroups) {
        if (ui.container.childElementCount > 0) ui.container.replaceChildren();
        ui.headers.clear();
        ui.tempDropEl = null;
        // R14: with no groups, the workspace shows a hover entry to create one.
        ui.newGroupButton = createNewGroupButton(wsId);
        ui.container.append(ui.newGroupButton);
        for (const row of rows) resetRow(row);
        const overflow = overflowInSection(section);
        if (overflow) wrapperOf(overflow).style.order = String(OVERFLOW_ORDER);
        return;
      }
      if (ui.newGroupButton) {
        if (typeof ui.newGroupButton.remove === "function") ui.newGroupButton.remove();
        ui.newGroupButton = null;
      }

      const { plan, seen } = buildPlan(ws, rows);
      // R8: keep exactly one roving tab stop in this workspace tree.
      const groupItems = plan.filter((item) => item.type === "group");
      const rovingValid =
        rovingFocus && rovingFocus.wsId === wsId && groupItems.some((item) => item.group.id === rovingFocus.groupId);
      if (rovingValid) ui.activeRoving = rovingFocus.groupId;
      else if (!ui.activeRoving || !groupItems.some((item) => item.group.id === ui.activeRoving)) {
        ui.activeRoving = groupItems.length ? groupItems[0].group.id : null;
      }
      let order = 10;
      for (const item of plan) {
        item.order = order++;
        if (item.type === "group") {
          ensureGroupHeader(ui, wsId, item);
        } else {
          const row = item.row;
          const wrapper = wrapperOf(row);
          wrapper.style.order = String(item.order);
          wrapper.classList.remove("dsh-st-hidden");
          delete wrapper.dataset.dshStHidden;
          row.dataset.dshStDepth = String(item.depth);
          row.style.setProperty("--dsh-st-indent", INDENT_BASE + item.depth * INDENT_STEP + "px");
          row.classList.remove("dsh-st-hidden");
          delete row.dataset.dshStHidden;
          installSessionRowDrag(row, wsId);
        }
      }

      const planGroupIds = new Set(plan.filter((item) => item.type === "group").map((item) => item.group.id));
      for (const [groupId, groupHeader] of Array.from(ui.headers.entries())) {
        if (planGroupIds.has(groupId)) continue;
        groupHeader.remove();
        ui.headers.delete(groupId);
      }

      for (const row of rows) {
        const id = sessionIdOf(row);
        if (!id || seen.has(id)) continue;
        const wrapper = wrapperOf(row);
        wrapper.classList.add("dsh-st-hidden");
        wrapper.dataset.dshStHidden = "1";
      }

      const overflow = overflowInSection(section);
      if (overflow) {
        wrapperOf(overflow).style.order = String(OVERFLOW_ORDER);
        // The native "show more" row often appears after our first attempt;
        // retry whenever a grouped workspace still has hidden sessions.
        maybeExpandAll(wsId);
        // rc.5 can nest the overflow row in a different section wrapper; use
        // the sidebar-wide fallback as well.
        expandGroupedOverflows();
      }
    }

    function disposeSectionUi(section, ui) {
      for (const unsubscribe of ui.listeners) {
        try {
          unsubscribe();
        } catch {
          /* ignore */
        }
      }
      ui.container.remove();
      for (const row of sessionRowsInSection(section)) resetRow(row);
      const overflow = overflowInSection(section);
      if (overflow) resetRow(overflow);
      const header = headerInSection(section);
      if (header) {
        wrapperOf(header).style.removeProperty("order");
        header.style.removeProperty("order");
      }
      for (const child of Array.from(section.children)) {
        if (child === header) continue;
        if (child.getAttribute("role") === "group") child.style.removeProperty("order");
      }
      section.removeAttribute("data-dsh-st-section");
      section.removeAttribute("data-dsh-st-ws");
      sectionUis.delete(section);
      if (editing && editing.wsId === ui.wsId) editing = null;
    }

    // ---------------------------------------------------------------------
    // Group mutations
    // ---------------------------------------------------------------------

    function createGroup(wsId, parentId, options) {
      const opts = options || {};
      const ws = getWorkspace(wsId, true);
      if (!ws) return;
      // A new group and its rename commit form one undo unit; commitRename or
      // cancelRename closes it.
      openHistoryTxn(PENDING_RENAME_LABEL);
      ensureWorkspaceExpanded(wsId);
      let parent = parentId ? findGroup(ws, parentId) : undefined;
      if (parentId && !parent) parentId = null;
      const name = uniqueGroupName(ws, parentId ?? null, t("groupDefault"));
      const group = {
        id: uid("g"),
        name,
        parentId: parentId ?? null,
        order: nextOrder(ws, parentId ?? null),
        collapsed: false,
      };
      ws.groups.push(group);
      if (parent) parent.collapsed = false;
      if (opts.assignSessionId) {
        ws.assignments[opts.assignSessionId] = group.id;
        ws.sessionOrder = ws.sessionOrder || {};
        ws.sessionOrder[opts.assignSessionId] = nextSessionOrder(ws, group.id);
      }
      saveState();
      editing = { wsId, groupId: group.id, draft: name, isNew: true };
      scheduleApply();
      if (!opts.silent) maybeExpandAll(wsId);
      return group;
    }

    async function createSession(wsId, groupId) {
      const sessions = getService("sessions");
      if (!sessions || typeof sessions.create !== "function") {
        toast(t("sessionCreateFailed"));
        return;
      }
      try {
        ensureWorkspaceExpanded(wsId);
        const sessionId = await sessions.create({ workspaceId: wsId });
        if (!sessionId) throw new Error("session create returned no id");

        // R3: "new session in the ungrouped bucket" must stay ungrouped.
        if (groupId && groupId !== UNGROUPED) {
          const ws = getWorkspace(wsId, true);
          const group = findGroup(ws, groupId);
          if (ws && group) {
            withHistory("newSession", () => {
              const previous = ws.assignments[sessionId];
              if (previous !== groupId) {
                normalizeGroupOrder(wsId, groupId);
                ws.assignments[sessionId] = groupId;
                ws.sessionOrder = ws.sessionOrder || {};
                ws.sessionOrder[sessionId] = nextSessionOrder(ws, groupId);
              }
              group.collapsed = false;
              let parentId = group.parentId;
              while (parentId) {
                const parent = findGroup(ws, parentId);
                if (!parent) break;
                parent.collapsed = false;
                parentId = parent.parentId;
              }
              saveState();
              scheduleApply();
            });
          }
        }

        const uiWorkspace = getService("uiWorkspace");
        if (uiWorkspace && typeof uiWorkspace.openSession === "function") {
          uiWorkspace.openSession(sessionId);
        }
      } catch (error) {
        console.warn("[" + MARK + "] could not create a session", error);
        toast(t("sessionCreateFailed"));
      }
    }

    function beginRename(wsId, groupId, isNew) {
      const ws = getWorkspace(wsId, false);
      const group = findGroup(ws, groupId);
      if (!group) return;
      editing = { wsId, groupId, draft: group.name, isNew: !!isNew };
      scheduleApply();
    }

    function commitRename() {
      if (!editing) return;
      const draft = editing;
      editing = null;
      const ws = getWorkspace(draft.wsId, false);
      const group = findGroup(ws, draft.groupId);
      if (!group) {
        finishHistoryTxn();
        return;
      }
      const name = String(draft.draft || "").trim();
      if (!name) {
        toast(t("nameRequired"));
        if (draft.isNew) removeGroupSilent(draft.wsId, draft.groupId);
        scheduleApply();
        finishHistoryTxn();
        return;
      }
      const previousName = group.name;
      group.name = uniqueGroupName(ws, group.parentId ?? null, name.slice(0, 80), group.id);
      saveState();
      scheduleApply();
      if (group.name !== previousName) toast(t("groupRenamed"));
      finishHistoryTxn();
    }

    function cancelRename() {
      if (!editing) return;
      const draft = editing;
      editing = null;
      if (draft.isNew) removeGroupSilent(draft.wsId, draft.groupId);
      scheduleApply();
      finishHistoryTxn();
    }

    function toggleGroup(wsId, groupId) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      const group = groupId === UNGROUPED ? undefined : findGroup(ws, groupId);
      if (groupId !== UNGROUPED && !group) return;
      const wasCollapsed = groupId === UNGROUPED ? ws.ungroupedCollapsed === true : group.collapsed === true;
      withHistory(wasCollapsed ? "expand" : "collapse", () => {
        if (groupId === UNGROUPED) {
          ws.ungroupedCollapsed = !ws.ungroupedCollapsed;
        } else {
          group.collapsed = !group.collapsed;
        }
        saveState();
        scheduleApply();
      });
    }

    function removeGroupSilent(wsId, groupId) {
      const ws = getWorkspace(wsId, false);
      const group = findGroup(ws, groupId);
      if (!ws || !group) return;
      const parentId = group.parentId ?? null;
      let movedSessions = 0;
      let movedChildren = 0;
      for (const child of ws.groups) {
        if (child.parentId !== groupId) continue;
        child.parentId = parentId;
        movedChildren += 1;
      }
      let destinationOrder = 0;
      if (parentId) {
        normalizeGroupOrder(wsId, parentId);
        destinationOrder = nextSessionOrder(ws, parentId);
      }
      for (const [sessionId, assigned] of Object.entries(ws.assignments)) {
        if (assigned !== groupId) continue;
        movedSessions += 1;
        if (parentId) {
          ws.assignments[sessionId] = parentId;
          ws.sessionOrder = ws.sessionOrder || {};
          ws.sessionOrder[sessionId] = destinationOrder;
          destinationOrder += 1;
        } else {
          delete ws.assignments[sessionId];
          if (ws.sessionOrder) delete ws.sessionOrder[sessionId];
        }
      }
      ws.groups = ws.groups.filter((candidate) => candidate.id !== groupId);
      // The destination must be visible, otherwise deleting a group looks
      // like it deleted its sessions too.
      if (parentId) {
        const parent = findGroup(ws, parentId);
        if (parent && (movedSessions > 0 || movedChildren > 0)) parent.collapsed = false;
      } else if (movedSessions > 0) {
        ws.ungroupedCollapsed = false;
      }
      if (ws.groups.length === 0) expandedAttempted.delete(wsId);
      if (ws.groups.length === 0) expandAttempts.delete(wsId);
      saveState();
    }

    function confirmDeleteGroup(wsId, groupId) {
      const ws = getWorkspace(wsId, false);
      const group = findGroup(ws, groupId);
      if (!group) return;
      openConfirm({
        title: t("deleteTitle"),
        message: t("deleteMessage", { name: group.name }),
        confirmText: t("delete"),
        danger: true,
        onConfirm: () => {
          withHistory("deleteGroup", () => {
            removeGroupSilent(wsId, groupId);
            scheduleApply();
            toast(t("groupDeleted", { name: group.name }));
          });
        },
      });
    }

    /** Apply a colour/icon patch to one group (R6). */
    function setGroupAppearance(wsId, groupId, patch) {
      const ws = getWorkspace(wsId, false);
      const group = findGroup(ws, groupId);
      if (!ws || !group || !patch) return;
      withHistory("appearance", () => {
        if (patch.color !== undefined) {
          if (patch.color === null) delete group.color;
          else if (GROUP_COLORS.includes(patch.color)) group.color = patch.color;
        }
        if (patch.icon !== undefined) {
          if (patch.icon === null) delete group.icon;
          else if (GROUP_ICONS.includes(patch.icon)) group.icon = patch.icon;
        }
        saveState();
        scheduleApply();
        toast(t("appearanceChanged"));
      });
    }

    function moveGroup(wsId, groupId, newParentId) {
      return withHistory("moveGroup", () => moveGroupCore(wsId, groupId, newParentId));
    }

    function moveGroupCore(wsId, groupId, newParentId) {
      const ws = getWorkspace(wsId, false);
      const group = findGroup(ws, groupId);
      if (!ws || !group) return;
      if (newParentId === groupId) return;
      const descendants = collectGroupIds(ws, groupId);
      if (newParentId && descendants.has(newParentId)) return;
      if (newParentId && !findGroup(ws, newParentId)) return;
      group.parentId = newParentId ?? null;
      group.order = nextOrder(ws, group.parentId);
      if (newParentId) {
        const parent = findGroup(ws, newParentId);
        if (parent) parent.collapsed = false;
      }
      saveState();
      scheduleApply();
      toast(t("groupMoved"));
    }

    function moveGroupOrder(wsId, groupId, action) {
      return withHistory("orderGroups", () => moveGroupOrderCore(wsId, groupId, action));
    }

    function moveGroupOrderCore(wsId, groupId, action) {
      const ws = getWorkspace(wsId, false);
      const group = findGroup(ws, groupId);
      if (!ws || !group) return;
      const parentId = group.parentId ?? null;
      const siblings = sortedChildren(ws, parentId).slice();
      const index = siblings.findIndex((candidate) => candidate.id === groupId);
      if (index < 0) return;
      let target = index;
      if (action === "up") target = index - 1;
      else if (action === "down") target = index + 1;
      else if (action === "top") target = 0;
      else if (action === "bottom") target = siblings.length - 1;
      if (target < 0 || target >= siblings.length || target === index) return;
      siblings.splice(index, 1);
      siblings.splice(target, 0, group);
      siblings.forEach((sibling, position) => {
        sibling.order = position;
      });
      saveState();
      scheduleApply();
      toast(t("groupOrderChanged"));
    }

    function sortGroupsByName(wsId, parentId) {
      return withHistory("orderGroups", () => sortGroupsByNameCore(wsId, parentId));
    }

    function sortGroupsByNameCore(wsId, parentId) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      const siblings = sortedChildren(ws, parentId ?? null)
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name));
      siblings.forEach((sibling, position) => {
        sibling.order = position;
      });
      saveState();
      scheduleApply();
      toast(t("groupOrderChanged"));
    }

    function moveSession(wsId, sessionId, groupId) {
      return withHistory("moveSession", () => moveSessionCore(wsId, sessionId, groupId));
    }

    function moveSessionCore(wsId, sessionId, groupId) {
      const ws = getWorkspace(wsId, true);
      if (!ws || !sessionId) return;
      if (!groupId) {
        delete ws.assignments[sessionId];
        if (ws.sessionOrder) delete ws.sessionOrder[sessionId];
      } else {
        const group = findGroup(ws, groupId);
        if (!group) return;
        const previous = ws.assignments[sessionId];
        if (previous !== groupId) normalizeGroupOrder(wsId, groupId);
        ws.assignments[sessionId] = groupId;
        if (previous !== groupId) {
          ws.sessionOrder = ws.sessionOrder || {};
          ws.sessionOrder[sessionId] = nextSessionOrder(ws, groupId);
        }
        group.collapsed = false;
        let parentId = group.parentId;
        while (parentId) {
          const parent = findGroup(ws, parentId);
          if (!parent) break;
          parent.collapsed = false;
          parentId = parent.parentId;
        }
      }
      saveState();
      scheduleApply();
      // Exactly one feedback per user action (R12): name the destination so the
      // change is verifiable without scanning the tree.
      const target = groupId ? findGroup(ws, groupId) : undefined;
      toast(target ? t("sessionMovedTo", { name: target.name }) : t("sessionMovedOut"));
    }

    function setAllGroupsCollapsed(wsId, collapsed) {
      return withHistory(collapsed ? "collapse" : "expand", () => setAllGroupsCollapsedCore(wsId, collapsed));
    }

    function setAllGroupsCollapsedCore(wsId, collapsed) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      for (const group of ws.groups) group.collapsed = collapsed;
      ws.ungroupedCollapsed = collapsed;
      saveState();
      scheduleApply();
    }

    function ensureWorkspaceExpanded(wsId) {
      const section = findSectionByWorkspace(wsId);
      if (!section) return;
      const header = headerInSection(section);
      if (header && header.getAttribute("aria-expanded") === "false") header.click();
    }

    function maybeExpandAll(wsId) {
      if (expandedAttempted.has(wsId) || expanding.has(wsId)) return;
      const ws = getWorkspace(wsId, false);
      const policy = autoExpandPolicy(ws);
      if (policy === "never") {
        // R7: never auto-expand, but say once that sessions are out of sight.
        if (!autoExpandWarned.has(wsId) && hasHiddenGroupedSessions(wsId)) {
          autoExpandWarned.add(wsId);
          toast(t("autoExpandNeverHint"));
        }
        return;
      }
      if (policy === "groupedOnly" && !hasHiddenGroupedSessions(wsId)) return;
      if ((expandAttempts.get(wsId) || 0) >= EXPAND_ATTEMPT_LIMIT) {
        console.warn(
          "[" + MARK + "] giving up auto-expanding workspace after " + EXPAND_ATTEMPT_LIMIT + " attempts",
          wsId,
        );
        return;
      }
      const section = findSectionByWorkspace(wsId);
      if (!section) return;
      const header = headerInSection(section);
      if (!header || header.getAttribute("aria-expanded") === "false") return;
      // Do not mark the workspace as attempted before the native "show more"
      // row exists. On a cold start it often appears after the first apply; if
      // we marked it now, the later decorate pass would be ignored and the
      // grouped sessions would stay hidden until a manual click.
      const overflow = overflowInSection(section);
      if (!overflow) return;
      // The native "show more" button is a toggle: when everything is
      // visible its aria-expanded is "true" and clicking it would collapse
      // the list back to the base watermark. Only expand while it is false.
      if (overflow.getAttribute("aria-expanded") === "true") return;
      expandedAttempted.add(wsId);
      expandAttempts.set(wsId, (expandAttempts.get(wsId) || 0) + 1);
      setTimeout(async () => {
        const clicked = await expandAllSessions(wsId, true);
        // The overflow row may disappear and reappear as React re-renders the
        // list. Keep the workspace retryable when nothing was clicked, and
        // retry once more when a partial expansion left an overflow behind.
        if (clicked === 0) {
          expandedAttempted.delete(wsId);
          return;
        }
        setTimeout(() => {
          const current = findSectionByWorkspace(wsId);
          const next = current ? overflowInSection(current) : undefined;
          if (next && next.getAttribute("aria-expanded") !== "true") {
            if ((expandAttempts.get(wsId) || 0) >= EXPAND_ATTEMPT_LIMIT) {
              console.warn(
                "[" + MARK + "] giving up auto-expanding workspace after " + EXPAND_ATTEMPT_LIMIT + " attempts",
                wsId,
              );
              return;
            }
            expandedAttempted.delete(wsId);
            maybeExpandAll(wsId);
          }
        }, 300);
      }, 120);
    }

    async function expandAllSessions(wsId, silent) {
      if (expanding.has(wsId)) return 0;
      expanding.add(wsId);
      let clicked = 0;
      try {
        for (let index = 0; index < 60; index++) {
          const section = findSectionByWorkspace(wsId);
          if (!section) {
            // React may briefly replace the workspace section while the
            // watermark update is committed; wait for the next render instead
            // of giving up with an overflow still present.
            await delay(80);
            continue;
          }
          const overflow = overflowInSection(section);
          if (!overflow) break;
          // The native button toggles: "true" means all sessions are already
          // visible and another click would collapse them. Stop instead of
          // fighting the native list.
          if (overflow.getAttribute("aria-expanded") === "true") break;
          overflow.click();
          clicked += 1;
          await delay(70);
        }
        if (clicked > 0 && !silent) toast(t("shownAll"));
      } finally {
        expanding.delete(wsId);
      }
      return clicked;
    }

    /** Auto-expand policy of a workspace (R7); missing means "always". */
    function autoExpandPolicy(ws) {
      const value = ws ? ws.autoExpand : undefined;
      return AUTO_EXPAND_MODES.includes(value) ? value : "always";
    }

    function setAutoExpand(wsId, mode) {
      if (!AUTO_EXPAND_MODES.includes(mode)) return;
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      if (autoExpandPolicy(ws) === mode) return;
      withHistory("autoExpand", () => {
        if (mode === "always") ws.autoExpand = undefined;
        else ws.autoExpand = mode;
        if (ws.autoExpand === undefined) delete ws.autoExpand;
        // Allow the new policy to act from a clean slate.
        expandedAttempted.delete(wsId);
        expandAttempts.delete(wsId);
        autoExpandWarned.delete(wsId);
        saveState();
        scheduleApply();
        toast(t("autoExpandChanged"));
      });
      maybeExpandAll(wsId);
    }

    /** True when at least one grouped session is not rendered (watermark). */
    function hasHiddenGroupedSessions(wsId) {
      const ws = getWorkspace(wsId, false);
      const section = findSectionByWorkspace(wsId);
      if (!ws || !section) return false;
      const rendered = new Set(sessionRowsInSection(section).map((row) => sessionIdOf(row)));
      for (const sessionId of Object.keys(ws.assignments)) {
        if (!findGroup(ws, ws.assignments[sessionId])) continue;
        if (!rendered.has(sessionId)) return true;
      }
      return false;
    }

    function workspaceIdForOverflow(button) {
      let node = button;
      for (let depth = 0; node && depth < 8; depth++) {
        let key = null;
        try {
          key = typeof node.getAttribute === "function" ? node.getAttribute("data-row-key") : null;
        } catch {
          key = null;
        }
        if (key && key.startsWith("workspace:")) return key.slice("workspace:".length);
        node = node.parentElement;
      }
      return null;
    }

    /**
     * DSH 0.2.2-rc.5 nests workspace sections and may render the native
     * overflow button outside the section's direct children. Scan the sidebar
     * as a fallback, but only expand workspaces that actually have groups.
     */
    function expandGroupedOverflows(round = 0) {
      let clicked = 0;
      for (const button of document.querySelectorAll('[data-row-key^="overflow:"]')) {
        if (button.getAttribute("aria-expanded") === "true") continue;
        let wsId = null;
        const section = typeof button.closest === "function" ? button.closest("[data-dsh-st-section]") : null;
        if (section) {
          const header = headerInSection(section);
          wsId = header ? headerWorkspaceId(header) : null;
        }
        if (!wsId) wsId = workspaceIdForOverflow(button);
        if (!wsId || !state.workspaces[wsId]?.groups?.length) continue;
        button.click();
        clicked += 1;
      }
      if (clicked > 0 && round < 6) {
        setTimeout(() => {
          if (!disposed) expandGroupedOverflows(round + 1);
        }, 250);
      }
      return clicked;
    }

    // ---------------------------------------------------------------------
    // Context menu contributions
    // ---------------------------------------------------------------------

    function workspaceForSession(sessionId) {
      try {
        const row = document.querySelector('[data-row-key="session:' + cssEscape(sessionId) + '"]');
        if (row) {
          const section = row.closest("[data-dsh-st-section]") || sectionForElement(row);
          const wsId = section && section.getAttribute("data-dsh-st-ws");
          if (wsId) return wsId;
          const header = section && headerInSection(section);
          if (header) return headerWorkspaceId(header);
        }
      } catch {
        /* CSS.escape may be unavailable */
      }
      try {
        const workspacesService = getService("workspaces");
        const items = workspacesService?.list?.getSnapshot?.()?.items || [];
        // Authoritative ownership, independent of whether the row is rendered.
        const owner = items.find(
          (workspace) => Array.isArray(workspace.sessionIds) && workspace.sessionIds.includes(sessionId),
        );
        if (owner && owner.workspaceId) return owner.workspaceId;

        const sessionsService = getService("sessions");
        const session = sessionsService?.list?.getSnapshot?.()?.byId?.[sessionId];
        const cwd = session?.cwd;
        if (cwd) {
          const target = normalizePath(cwd);
          const match = items.find((workspace) => normalizePath(workspace.path) === target);
          if (match) return match.workspaceId;
        }
      } catch {
        /* optional service */
      }
      return undefined;
    }

    function nextSessionOrder(ws, groupId) {
      let max = -1;
      if (!ws || !ws.assignments) return 0;
      for (const [sessionId, assigned] of Object.entries(ws.assignments)) {
        if (assigned !== groupId) continue;
        const order = ws.sessionOrder ? ws.sessionOrder[sessionId] : undefined;
        if (Number.isFinite(order)) max = Math.max(max, order);
      }
      return max + 1;
    }

    function normalizeGroupOrder(wsId, groupId) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      ws.sessionOrder = ws.sessionOrder || {};
      const members = orderedGroupMembers(wsId, groupId);
      members.forEach((sessionId, index) => {
        ws.sessionOrder[sessionId] = index;
      });
    }

    /** Native workspace order of sessions, used when a group has no custom order. */
    function nativeSessionOrder(wsId) {
      const order = new Map();
      try {
        const workspacesService = getService("workspaces");
        const items = workspacesService?.list?.getSnapshot?.()?.items || [];
        const workspace = items.find((candidate) => candidate && candidate.workspaceId === wsId);
        const ids = workspace && Array.isArray(workspace.sessionIds) ? workspace.sessionIds : [];
        ids.forEach((sessionId, index) => {
          if (typeof sessionId === "string" && !order.has(sessionId)) order.set(sessionId, index);
        });
      } catch {
        /* optional service */
      }
      return order;
    }

    /**
     * All members of a group from `ws.assignments` (not just rendered DOM
     * rows), ordered by custom sessionOrder and then by the workspace's native
     * session order. Hidden-behind-watermark sessions must take part in
     * renumbering, otherwise visible rows would overwrite their numbers.
     *
     * `UNGROUPED` addresses sessions outside every group (R3): their order
     * lives in the same `sessionOrder` map, so the bucket is sortable just like
     * a real group.
     */
    function orderedGroupMembers(wsId, groupId) {
      const ws = getWorkspace(wsId, false);
      if (!ws || !ws.assignments) return [];
      const wantUngrouped = groupId === UNGROUPED || groupId === undefined;
      const nativeOrder = nativeSessionOrder(wsId);
      const candidates = new Set();
      for (const sessionId of Object.keys(ws.assignments)) candidates.add(sessionId);
      for (const sessionId of Object.keys(ws.sessionOrder || {})) candidates.add(sessionId);
      for (const sessionId of nativeOrder.keys()) candidates.add(sessionId);
      const members = [];
      let insertion = 0;
      for (const sessionId of candidates) {
        const assigned = groupIdOf(ws, sessionId);
        if (wantUngrouped ? assigned !== undefined : assigned !== groupId) continue;
        members.push({
          id: sessionId,
          order: ws.sessionOrder ? ws.sessionOrder[sessionId] : undefined,
          native: nativeOrder.has(sessionId) ? nativeOrder.get(sessionId) : Infinity,
          insertion: insertion++,
        });
      }
      members.sort((a, b) => {
        const aOrdered = Number.isFinite(a.order);
        const bOrdered = Number.isFinite(b.order);
        if (aOrdered && bOrdered && a.order !== b.order) return a.order - b.order;
        if (aOrdered !== bOrdered) return aOrdered ? -1 : 1;
        if (a.native !== b.native) return a.native - b.native;
        return a.insertion - b.insertion;
      });
      return members.map((member) => member.id);
    }

    /** Assignment of a session, ignoring references to deleted groups. */
    function groupIdOf(ws, sessionId) {
      const assigned = ws && ws.assignments ? ws.assignments[sessionId] : undefined;
      if (!assigned) return undefined;
      return findGroup(ws, assigned) ? assigned : undefined;
    }

    function sessionOrderInfo(wsId, sessionId) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return null;
      const groupId = groupIdOf(ws, sessionId) ?? UNGROUPED;
      const members = orderedGroupMembers(wsId, groupId);
      let index = members.indexOf(sessionId);
      if (index < 0) {
        // Degraded mode (no workspaces service): an ungrouped session that was
        // never ordered is not a known candidate yet. Treat it as the last
        // member so the first sort still works.
        if (groupId !== UNGROUPED) return null;
        members.push(sessionId);
        index = members.length - 1;
      }
      let custom = false;
      for (const id of members) {
        const order = ws.sessionOrder ? ws.sessionOrder[id] : undefined;
        if (Number.isFinite(order)) {
          custom = true;
          break;
        }
      }
      return { groupId, index, length: members.length, custom };
    }

    function moveSessionOrder(wsId, sessionId, action) {
      return withHistory("orderSessions", () => moveSessionOrderCore(wsId, sessionId, action));
    }

    function moveSessionOrderCore(wsId, sessionId, action) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      const info = sessionOrderInfo(wsId, sessionId);
      if (!info) return;
      const members = orderedGroupMembers(wsId, info.groupId);
      let index = members.indexOf(sessionId);
      if (index < 0) {
        if (info.groupId !== UNGROUPED) return;
        members.push(sessionId);
        index = members.length - 1;
      }
      let target = index;
      if (action === "up") target = index - 1;
      else if (action === "down") target = index + 1;
      else if (action === "top") target = 0;
      else if (action === "bottom") target = members.length - 1;
      if (target < 0 || target >= members.length || target === index) return;
      members.splice(index, 1);
      members.splice(target, 0, sessionId);
      ws.sessionOrder = ws.sessionOrder || {};
      members.forEach((id, position) => {
        ws.sessionOrder[id] = position;
      });
      saveState();
      scheduleApply();
      toast(t("sessionOrderChanged"));
    }

    function resetGroupOrder(wsId, groupId) {
      return withHistory("orderSessions", () => resetGroupOrderCore(wsId, groupId));
    }

    function resetGroupOrderCore(wsId, groupId) {
      const ws = getWorkspace(wsId, false);
      if (!ws || !ws.sessionOrder) return;
      const wantUngrouped = groupId === UNGROUPED;
      for (const sessionId of Object.keys(ws.sessionOrder)) {
        const bucket = groupIdOf(ws, sessionId);
        if (wantUngrouped ? bucket === undefined : bucket === groupId) delete ws.sessionOrder[sessionId];
      }
      saveState();
      scheduleApply();
      toast(t("orderResetDone"));
    }

    /**
     * "Move session" submenu entries (R13). Up to 12 groups stay flat with the
     * current group pinned on top; more than that switch to one extra cascade
     * level bucketed by the group's first character, so the target is at most
     * three clicks away.
     */
    function moveSessionMenuChildren(ws, wsId, sessionId) {
      const entries = ws ? flattenGroups(ws) : [];
      const current = ws ? ws.assignments[sessionId] : undefined;
      const entry = ({ group, depth }) => ({
        id: "move:" + group.id,
        // Visual padding is not part of the platform menu API, so indentation
        // uses spaces instead of full-width characters.
        label: "  ".repeat(Math.min(depth, 6)) + group.name + (current === group.id ? " ✓" : ""),
        disabled: current === group.id,
        run: () => moveSession(wsId, sessionId, group.id),
      });
      const children = [];
      const pinned = entries.filter((item) => item.group.id === current);
      const rest = entries.filter((item) => item.group.id !== current);
      for (const item of pinned) children.push(entry(item));
      if (entries.length === 0) {
        children.push({ id: "move:empty", label: t("noGroups"), disabled: true });
      } else if (rest.length <= MOVE_MENU_FLAT_LIMIT) {
        for (const item of rest) children.push(entry(item));
      } else {
        const buckets = new Map();
        for (const item of rest) {
          const key = moveBucketKey(item.group.name);
          const list = buckets.get(key) || [];
          list.push(item);
          buckets.set(key, list);
        }
        for (const [key, list] of buckets) {
          children.push({ id: "move:bucket:" + key, label: key, children: list.map(entry) });
        }
      }
      children.push({
        id: "move:new",
        label: t("newGroupAndMove") + "…",
        separatorBefore: true,
        run: () => createGroup(wsId, null, { assignSessionId: sessionId }),
      });
      if (current !== undefined) {
        children.push({
          id: "move:none",
          label: t("removeFromGroup"),
          separatorBefore: true,
          run: () => moveSession(wsId, sessionId, null),
        });
      }
      return children;
    }

    function moveBucketKey(name) {
      const first = String(name || "").trim().charAt(0).toUpperCase();
      if (/[A-Z]/.test(first)) {
        if (first <= "F") return "A-F";
        if (first <= "M") return "G-M";
        if (first <= "S") return "N-S";
        return "T-Z";
      }
      if (/[0-9]/.test(first)) return "0-9";
      return t("moveBucketOther");
    }

    function flattenGroups(ws) {
      const result = [];
      const byParent = new Map();
      for (const group of ws.groups) {
        const parentId = group.parentId ?? null;
        const list = byParent.get(parentId) || [];
        list.push(group);
        byParent.set(parentId, list);
      }
      for (const list of byParent.values()) {
        list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
      }
      const walk = (parentId, depth) => {
        for (const group of byParent.get(parentId) || []) {
          result.push({ group, depth });
          walk(group.id, depth + 1);
        }
      };
      walk(null, 0);
      return result;
    }

    function installContextMenus(ctx) {
      if (!ctx.contextMenus || typeof ctx.contextMenus.register !== "function") return;
      ctx.effect(
        () =>
          ctx.contextMenus.register({
            id: MARK + ".workspace",
            target: "workspace",
            order: 250,
            resolve: ({ workspaceId, displayTitle }) => {
              if (!workspaceId) return [];
              const ws = getWorkspace(workspaceId, false);
              const hasGroups = !!ws && ws.groups.length > 0;
              const policy = autoExpandPolicy(ws);
              const check = (mode) => (policy === mode ? "✓ " : "");
              return [
                { id: "new-session", label: t("newSession"), run: () => createSession(workspaceId) },
                { id: "new-group", label: t("newGroup") + "…", run: () => createGroup(workspaceId, null) },
                { id: "show-all", label: t("showAll"), run: () => expandAllSessions(workspaceId, false) },
                { id: "expand-groups", label: t("expandAllGroups"), run: () => setAllGroupsCollapsed(workspaceId, false) },
                { id: "collapse-groups", label: t("collapseAllGroups"), run: () => setAllGroupsCollapsed(workspaceId, true) },
                {
                  id: "manage-groups",
                  label: t("manageGroups") + "…",
                  disabled: !hasGroups,
                  run: () => openManagePanel(workspaceId),
                },
                {
                  id: "auto-expand",
                  label: t("autoExpand"),
                  disabled: !hasGroups,
                  children: [
                    {
                      id: "auto-expand:always",
                      label: check("always") + t("autoExpandAlways"),
                      disabled: policy === "always",
                      run: () => setAutoExpand(workspaceId, "always"),
                    },
                    {
                      id: "auto-expand:groupedOnly",
                      label: check("groupedOnly") + t("autoExpandGroupedOnly"),
                      disabled: policy === "groupedOnly",
                      run: () => setAutoExpand(workspaceId, "groupedOnly"),
                    },
                    {
                      id: "auto-expand:never",
                      label: check("never") + t("autoExpandNever"),
                      disabled: policy === "never",
                      run: () => setAutoExpand(workspaceId, "never"),
                    },
                  ],
                },
                {
                  id: "clear-groups",
                  label: t("clearGroups") + "…",
                  disabled: !hasGroups,
                  run: () => confirmClearGroups(workspaceId, displayTitle),
                },
                { id: "export-data", label: t("exportData"), separatorBefore: true, run: exportData },
                { id: "import-data", label: t("importData") + "…", run: pickImportFile },
              ];
            },
          }),
        MARK + ": workspace menu",
      );
      ctx.effect(
        () =>
          ctx.contextMenus.register({
            id: MARK + ".group",
            target: MARK + "-group",
            order: 100,
            resolve: ({ workspaceId, groupId }) => {
              const ws = getWorkspace(workspaceId, false);
              const group = findGroup(ws, groupId);
              if (!group) return [];
              const parentId = group.parentId ?? null;
              const siblings = sortedChildren(ws, parentId);
              const orderIndex = siblings.findIndex((candidate) => candidate.id === groupId);
              const orderLast = siblings.length - 1;
              return [
                {
                  id: "new-session",
                  label: t("newSessionInGroup"),
                  run: () => createSession(workspaceId, groupId),
                },
                { id: "subgroup", label: t("newSubgroup") + "…", run: () => createGroup(workspaceId, groupId) },
                { id: "rename", label: t("rename") + "…", run: () => beginRename(workspaceId, groupId, false) },
                {
                  id: "toggle",
                  label: group.collapsed ? t("expand") : t("collapse"),
                  run: () => toggleGroup(workspaceId, groupId),
                },
                {
                  id: "top",
                  label: t("moveTop"),
                  disabled: !group.parentId,
                  run: () => moveGroup(workspaceId, groupId, null),
                },
                {
                  id: "order",
                  label: t("orderGroups"),
                  children: [
                    {
                      id: "order:top",
                      label: t("orderTop"),
                      disabled: orderIndex <= 0,
                      run: () => moveGroupOrder(workspaceId, groupId, "top"),
                    },
                    {
                      id: "order:up",
                      label: t("orderUp"),
                      disabled: orderIndex <= 0,
                      run: () => moveGroupOrder(workspaceId, groupId, "up"),
                    },
                    {
                      id: "order:down",
                      label: t("orderDown"),
                      disabled: orderIndex < 0 || orderIndex >= orderLast,
                      run: () => moveGroupOrder(workspaceId, groupId, "down"),
                    },
                    {
                      id: "order:bottom",
                      label: t("orderBottom"),
                      disabled: orderIndex < 0 || orderIndex >= orderLast,
                      run: () => moveGroupOrder(workspaceId, groupId, "bottom"),
                    },
                    {
                      id: "order:name",
                      label: t("orderByName"),
                      separatorBefore: true,
                      disabled: siblings.length < 2,
                      run: () => sortGroupsByName(workspaceId, parentId),
                    },
                  ],
                },
                {
                  id: "appearance",
                  label: t("appearance"),
                  children: [
                    ...GROUP_COLORS.map((color) => ({
                      id: "color:" + color,
                      label:
                        (group.color === color ? "✓ " : "") +
                        "● " +
                        t("color" + color.charAt(0).toUpperCase() + color.slice(1)),
                      run: () => setGroupAppearance(workspaceId, groupId, { color: group.color === color ? null : color }),
                    })),
                    ...GROUP_ICONS.map((iconName, index) => ({
                      id: "icon:" + iconName,
                      label: (group.icon === iconName ? "✓ " : "") + t("icon" + iconName.charAt(0).toUpperCase() + iconName.slice(1)),
                      separatorBefore: index === 0,
                      run: () => setGroupAppearance(workspaceId, groupId, { icon: group.icon === iconName ? null : iconName }),
                    })),
                  ],
                },
                {
                  id: "delete",
                  label: t("deleteGroup"),
                  danger: true,
                  separatorBefore: true,
                  run: () => confirmDeleteGroup(workspaceId, groupId),
                },
              ];
            },
          }),
        MARK + ": group menu",
      );
      ctx.effect(
        () =>
          ctx.contextMenus.register({
            id: MARK + ".ungrouped",
            target: MARK + "-ungrouped",
            order: 100,
            resolve: ({ workspaceId }) => {
              const ws = getWorkspace(workspaceId, false);
              if (!ws) return [];
              const members = orderedGroupMembers(workspaceId, UNGROUPED);
              const collapsed = ws.ungroupedCollapsed === true;
              const custom = members.some((id) => Number.isFinite(ws.sessionOrder ? ws.sessionOrder[id] : undefined));
              return [
                // R3 spec 4: a session created here must stay ungrouped.
                {
                  id: "new-session",
                  label: t("newSessionInGroup"),
                  run: () => createSession(workspaceId, UNGROUPED),
                },
                {
                  id: "toggle",
                  label: collapsed ? t("expand") : t("collapse"),
                  run: () => toggleGroup(workspaceId, UNGROUPED),
                },
                {
                  id: "reset-order",
                  label: t("orderReset"),
                  separatorBefore: true,
                  disabled: !custom,
                  run: () => resetGroupOrder(workspaceId, UNGROUPED),
                },
              ];
            },
          }),
        MARK + ": ungrouped menu",
      );
      ctx.effect(
        () =>
          ctx.contextMenus.register({
            id: MARK + ".session",
            target: "session",
            order: 350,
            resolve: ({ sessionId }) => {
              const wsId = workspaceForSession(sessionId);
              if (!wsId) return [];
              const ws = getWorkspace(wsId, false);
              const moveChildren = moveSessionMenuChildren(ws, wsId, sessionId);
              const items = [{ id: "move", label: t("moveSession"), children: moveChildren }];
              const orderInfo = sessionOrderInfo(wsId, sessionId);
              if (orderInfo && (orderInfo.length > 1 || orderInfo.custom)) {
                const last = orderInfo.length - 1;
                items.push({
                  id: "order",
                  label: t("orderSessions"),
                  children: [
                    {
                      id: "order:top",
                      label: t("orderTop"),
                      disabled: orderInfo.index === 0,
                      run: () => moveSessionOrder(wsId, sessionId, "top"),
                    },
                    {
                      id: "order:up",
                      label: t("orderUp"),
                      disabled: orderInfo.index === 0,
                      run: () => moveSessionOrder(wsId, sessionId, "up"),
                    },
                    {
                      id: "order:down",
                      label: t("orderDown"),
                      disabled: orderInfo.index >= last,
                      run: () => moveSessionOrder(wsId, sessionId, "down"),
                    },
                    {
                      id: "order:bottom",
                      label: t("orderBottom"),
                      disabled: orderInfo.index >= last,
                      run: () => moveSessionOrder(wsId, sessionId, "bottom"),
                    },
                    {
                      id: "order:reset",
                      label: t("orderReset"),
                      separatorBefore: true,
                      disabled: !orderInfo.custom,
                      run: () => resetGroupOrder(wsId, orderInfo.groupId),
                    },
                  ],
                });
              }
              return items;
            },
          }),
        MARK + ": session menu",
      );
    }

    function openGroupMiniMenu(wsId, groupId, x, y) {
      // Reuse the platform context-menu overlay with a plugin-private target;
      // the group action buttons cover the same verbs for pointer users.
      try {
        const menus = getService("contextMenus");
        if (menus?.open) {
          menus.open({ kind: MARK + "-group", value: { workspaceId: wsId, groupId } }, { x, y });
          return;
        }
      } catch {
        /* fall through */
      }
      // Never start a rename from a failed context-menu gesture: that would
      // change the group name by accident.
      toast(t("miniMenuUnavailable"));
    }

    /** Context menu of the virtual "ungrouped" row (R3). */
    function openUngroupedMiniMenu(wsId, x, y) {
      try {
        const menus = getService("contextMenus");
        if (menus?.open) {
          menus.open({ kind: MARK + "-ungrouped", value: { workspaceId: wsId } }, { x, y });
          return;
        }
      } catch {
        /* fall through */
      }
      toast(t("miniMenuUnavailable"));
    }

    // ---------------------------------------------------------------------
    // Dialog primitives
    // ---------------------------------------------------------------------

    function openConfirm({ title, message, confirmText, danger, onConfirm }) {
      const returnFocus = document.activeElement;
      const backdrop = document.createElement("div");
      backdrop.className = "dsh-st-backdrop";
      const dialog = document.createElement("div");
      dialog.className = "dsh-st-dialog";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      const headingId = MARK + "-confirm-title";
      const heading = document.createElement("h2");
      heading.className = "dsh-st-dialog-title";
      heading.id = headingId;
      heading.textContent = title;
      dialog.setAttribute("aria-labelledby", headingId);
      const body = document.createElement("p");
      body.className = "dsh-st-dialog-message";
      body.textContent = message;
      const actions = document.createElement("div");
      actions.className = "dsh-st-dialog-actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "dsh-st-btn";
      cancel.textContent = t("cancel");
      const ok = document.createElement("button");
      ok.type = "button";
      ok.className = "dsh-st-btn " + (danger ? "dsh-st-btn-danger" : "dsh-st-btn-primary");
      ok.textContent = confirmText || t("confirm");
      actions.append(cancel, ok);
      dialog.append(heading, body, actions);
      backdrop.append(dialog);

      let closed = false;
      const close = (restore) => {
        if (closed) return;
        closed = true;
        document.removeEventListener("keydown", onKey, true);
        backdrop.remove();
        dialogEls = dialogEls.filter((item) => item !== backdrop);
        if (restore !== false) restoreFocus(returnFocus);
      };
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        } else if (event.key === "Tab") {
          trapTabKey(dialog, event);
        }
      };
      cancel.addEventListener("click", close);
      ok.addEventListener("click", () => {
        close();
        onConfirm();
      });
      backdrop.addEventListener("mousedown", (event) => {
        if (event.target === backdrop) close();
      });
      document.addEventListener("keydown", onKey, true);
      document.body.append(backdrop);
      dialogEls.push(backdrop);
      requestAnimationFrame(() => (danger ? cancel : ok).focus());
    }

    /** Import dialog with replace/merge modes and a live preview (R5). */
    function openImportDialog({ next }) {
      const empty = !hasGroupData(next);
      const preview = previewMerge(state, next);
      let selected = "replace";
      const returnFocus = document.activeElement;

      const backdrop = document.createElement("div");
      backdrop.className = "dsh-st-backdrop";
      const dialog = document.createElement("div");
      dialog.className = "dsh-st-dialog";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      const headingId = MARK + "-import-title";
      const heading = document.createElement("h2");
      heading.className = "dsh-st-dialog-title";
      heading.id = headingId;
      heading.textContent = t("importTitle");
      dialog.setAttribute("aria-labelledby", headingId);

      const modes = document.createElement("div");
      modes.className = "dsh-st-modes";
      modes.setAttribute("role", "group");
      modes.setAttribute("aria-label", t("importModeLabel"));
      const makeMode = (mode, label) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "dsh-st-mode";
        button.dataset.mode = mode;
        button.textContent = label;
        button.addEventListener("click", () => {
          selected = mode;
          paint();
        });
        return button;
      };
      const replaceButton = makeMode("replace", t("importModeReplace"));
      const mergeButton = makeMode("merge", t("importModeMerge"));
      modes.append(replaceButton, mergeButton);

      const body = document.createElement("p");
      body.className = "dsh-st-dialog-message";
      const previewList = document.createElement("ul");
      previewList.className = "dsh-st-preview";
      const actions = document.createElement("div");
      actions.className = "dsh-st-dialog-actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "dsh-st-btn";
      cancel.textContent = t("cancel");
      const ok = document.createElement("button");
      ok.type = "button";
      ok.className = "dsh-st-btn dsh-st-btn-primary";
      ok.textContent = t("importConfirm");
      actions.append(cancel, ok);
      dialog.append(heading, modes, body, previewList, actions);
      backdrop.append(dialog);

      const paintList = (lines) => {
        previewList.replaceChildren();
        for (const line of lines) {
          const item = document.createElement("li");
          item.className = "dsh-st-preview-item";
          item.textContent = line;
          previewList.append(item);
        }
      };
      const paint = () => {
        replaceButton.setAttribute("aria-pressed", selected === "replace" ? "true" : "false");
        mergeButton.setAttribute("aria-pressed", selected === "merge" ? "true" : "false");
        if (selected === "merge") {
          body.textContent = t("importMergeMessage", preview);
          const lines = [];
          if (preview.added > 0) lines.push(t("previewAdd", { n: preview.added }));
          if (preview.updated > 0) lines.push(t("previewUpdate", { m: preview.updated }));
          if (preview.changes > 0) lines.push(t("previewChange", { k: preview.changes }));
          if (lines.length === 0) lines.push(t("importNothing"));
          paintList(lines);
          ok.textContent = t("importModeMerge");
          ok.className = "dsh-st-btn dsh-st-btn-primary";
        } else {
          body.textContent = empty
            ? t("importClearMessage", countState(state))
            : t("importMessage", countState(next));
          paintList([]);
          ok.textContent = t("importConfirm");
          ok.className = "dsh-st-btn " + (empty ? "dsh-st-btn-danger" : "dsh-st-btn-primary");
        }
      };
      paint();

      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        document.removeEventListener("keydown", onKey, true);
        backdrop.remove();
        dialogEls = dialogEls.filter((item) => item !== backdrop);
        restoreFocus(returnFocus);
      };
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        } else if (event.key === "Tab") {
          trapTabKey(dialog, event);
        }
      };
      cancel.addEventListener("click", close);
      ok.addEventListener("click", () => {
        close();
        const mode = selected;
        // An import is destructive but still linear: record one history unit
        // so Ctrl+Z restores the previous tree. Cross-window adoption keeps
        // clearing the stack because that lineage is unknown.
        if (mode === "merge") {
          withHistory("importMergeData", () => {
            state = previewMerge(state, next).merged;
            saveState(true);
            scheduleApply();
          });
          toast(t("importedMerged"));
        } else {
          withHistory("importData", () => {
            state = next;
            saveState(true);
            scheduleApply();
          });
          toast(t("imported"));
        }
      });
      backdrop.addEventListener("mousedown", (event) => {
        if (event.target === backdrop) close();
      });
      document.addEventListener("keydown", onKey, true);
      document.body.append(backdrop);
      dialogEls.push(backdrop);
      requestAnimationFrame(() => replaceButton.focus());
    }

    /**
     * Group management panel (R4): tree overview, name filter, batch
     * collapse/expand/move/delete and sort-by-name. Every action is one history
     * unit and one confirmation, matching the per-row verbs.
     */
    function openManagePanel(wsId) {
      const ws = getWorkspace(wsId, false);
      if (!ws) return;
      const returnFocus = document.activeElement;
      const backdrop = document.createElement("div");
      backdrop.className = "dsh-st-backdrop";
      const dialog = document.createElement("div");
      dialog.className = "dsh-st-dialog dsh-st-panel";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      const headingId = MARK + "-panel-title";
      const heading = document.createElement("h2");
      heading.className = "dsh-st-dialog-title";
      heading.id = headingId;
      heading.textContent = t("manageGroupsTitle");
      dialog.setAttribute("aria-labelledby", headingId);

      const filter = document.createElement("input");
      filter.type = "search";
      filter.className = "dsh-st-dialog-field";
      filter.setAttribute("aria-label", t("filterGroups"));
      filter.placeholder = t("filterGroups");

      const list = document.createElement("div");
      list.className = "dsh-st-panel-list";
      const status = document.createElement("p");
      status.className = "dsh-st-dialog-message";
      const toolbar = document.createElement("div");
      toolbar.className = "dsh-st-panel-toolbar";
      const actions = document.createElement("div");
      actions.className = "dsh-st-dialog-actions";

      const selection = new Set();
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        document.removeEventListener("keydown", onKey, true);
        backdrop.remove();
        dialogEls = dialogEls.filter((item) => item !== backdrop);
        restoreFocus(returnFocus);
      };
      const onKey = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        } else if (event.key === "Tab") {
          trapTabKey(dialog, event);
        }
      };

      const button = (label, onClick, className) => {
        const element = document.createElement("button");
        element.type = "button";
        element.className = "dsh-st-btn " + (className || "");
        element.textContent = label;
        element.addEventListener("click", onClick);
        return element;
      };

      const render = () => {
        const query = String(filter.value || "").trim().toLowerCase();
        const rows = flattenGroups(ws).filter(
          (item) => !query || item.group.name.toLowerCase().includes(query),
        );
        list.replaceChildren();
        if (rows.length === 0) {
          const empty = document.createElement("p");
          empty.className = "dsh-st-panel-empty";
          empty.textContent = t("panelEmpty");
          list.append(empty);
        }
        for (const item of rows) {
          const row = document.createElement("label");
          row.className = "dsh-st-panel-row";
          row.dataset.groupId = item.group.id;
          row.style.setProperty("--dsh-st-panel-indent", item.depth * 14 + "px");
          const check = document.createElement("input");
          check.type = "checkbox";
          check.className = "dsh-st-panel-check";
          check.checked = selection.has(item.group.id);
          check.setAttribute("aria-label", item.group.name);
          check.addEventListener("change", () => {
            if (check.checked) selection.add(item.group.id);
            else selection.delete(item.group.id);
            paintStatus();
          });
          const name = document.createElement("span");
          name.className = "dsh-st-panel-name";
          name.textContent = item.group.name;
          const count = document.createElement("span");
          count.className = "dsh-st-count";
          count.textContent = String(orderedGroupMembers(wsId, item.group.id).length);
          row.append(check, name, count);
          list.append(row);
        }
        status.textContent = selection.size ? t("selectedCount", { n: selection.size }) : "";
        rebuildMoveSelect();
      };

      const paintStatus = () => {
        status.textContent = selection.size ? t("selectedCount", { n: selection.size }) : "";
      };

      const moveSelect = document.createElement("select");
      moveSelect.className = "dsh-st-panel-select";
      moveSelect.setAttribute("aria-label", t("moveSelectedTo"));
      const rebuildMoveSelect = () => {
        moveSelect.replaceChildren();
        const top = document.createElement("option");
        top.value = "";
        top.textContent = t("moveToTopLevel");
        moveSelect.append(top);
        for (const item of flattenGroups(ws)) {
          const option = document.createElement("option");
          option.value = item.group.id;
          option.textContent = "  ".repeat(Math.min(item.depth, 6)) + item.group.name;
          moveSelect.append(option);
        }
      };

      const sortAllByName = () => {
        withHistory("orderGroups", () => {
          const parents = new Set([null]);
          for (const group of ws.groups) parents.add(group.parentId ?? null);
          for (const parentId of parents) {
            const siblings = sortedChildren(ws, parentId).slice().sort((a, b) => a.name.localeCompare(b.name));
            siblings.forEach((sibling, position) => {
              sibling.order = position;
            });
          }
          saveState();
          scheduleApply();
          toast(t("groupOrderChanged"));
        });
        render();
      };

      const setCollapsed = (collapsed) => {
        withHistory(collapsed ? "collapse" : "expand", () => {
          for (const group of ws.groups) group.collapsed = collapsed;
          saveState();
          scheduleApply();
        });
        render();
      };

      const moveSelected = () => {
        if (!selection.size) {
          toast(t("selectNone"));
          return;
        }
        const targetId = moveSelect.value || null;
        const ids = Array.from(selection);
        withHistory("moveGroup", () => {
          for (const id of ids) {
            const group = findGroup(ws, id);
            if (!group) continue;
            if (targetId && (id === targetId || collectGroupIds(ws, id).has(targetId))) continue;
            group.parentId = targetId;
            group.order = nextOrder(ws, targetId);
          }
          if (targetId) {
            const parent = findGroup(ws, targetId);
            if (parent) parent.collapsed = false;
          }
          saveState();
          scheduleApply();
          toast(t("groupMoved"));
        });
        render();
      };

      const deleteSelected = () => {
        if (!selection.size) {
          toast(t("selectNone"));
          return;
        }
        const ids = Array.from(selection);
        openConfirm({
          title: t("deleteSelectedTitle"),
          message: t("deleteSelectedMessage", { n: ids.length }),
          confirmText: t("delete"),
          danger: true,
          onConfirm: () => {
            withHistory("deleteGroup", () => {
              for (const id of ids) removeGroupSilent(wsId, id);
              scheduleApply();
              toast(t("deleteSelectedDone", { n: ids.length }));
            });
            selection.clear();
            render();
          },
        });
      };

      toolbar.append(
        button(t("selectAll"), () => {
          for (const item of flattenGroups(ws)) selection.add(item.group.id);
          render();
        }),
        button(t("selectNone"), () => {
          selection.clear();
          render();
        }),
        button(t("expandAllGroups"), () => setCollapsed(false)),
        button(t("collapseAllGroups"), () => setCollapsed(true)),
        button(t("orderByName"), sortAllByName),
        button(t("deleteSelected"), deleteSelected, "dsh-st-btn-danger"),
      );
      const moveToolbar = document.createElement("div");
      moveToolbar.className = "dsh-st-panel-toolbar";
      moveToolbar.append(moveSelect, button(t("moveSelectedTo"), moveSelected));
      const footer = document.createElement("div");
      footer.className = "dsh-st-dialog-actions";
      footer.append(button(t("close"), close));
      actions.append(footer);

      dialog.append(heading, filter, list, status, toolbar, moveToolbar, actions);
      backdrop.append(dialog);
      filter.addEventListener("input", render);
      backdrop.addEventListener("mousedown", (event) => {
        if (event.target === backdrop) close();
      });
      document.addEventListener("keydown", onKey, true);
      document.body.append(backdrop);
      dialogEls.push(backdrop);
      render();
      requestAnimationFrame(() => filter.focus());
    }

    function toastHost() {
      if (toastElsHost && toastElsHost.isConnected) return toastElsHost;
      toastElsHost = document.createElement("div");
      toastElsHost.className = "dsh-st-toasts";
      // R11: a polite live region announces every toast to screen readers.
      toastElsHost.setAttribute("role", "status");
      toastElsHost.setAttribute("aria-live", "polite");
      toastElsHost.setAttribute("aria-atomic", "false");
      document.body.append(toastElsHost);
      return toastElsHost;
    }

    function toast(text) {
      const host = toastHost();
      const element = document.createElement("div");
      element.className = "dsh-st-toast";
      element.textContent = text;
      host.append(element);
      toastEl = element;
      // Queue, never replace: keep the last few visible, drop the oldest.
      while (host.childElementCount > TOAST_LIMIT && host.children.length > 0) {
        const oldest = host.children[0];
        if (typeof oldest.remove === "function") oldest.remove();
        if (oldest === toastEl) break;
      }
      setTimeout(() => {
        // Only this element leaves; a newer toast is never cleared by an old timer.
        if (typeof element.remove === "function") element.remove();
        if (toastEl === element) toastEl = null;
      }, 2200);
    }

    // ---- dialog focus management (R11) ------------------------------------

    function dialogFocusables(dialog) {
      const nodes = [];
      const walk = (node) => {
        for (const child of Array.from(node.children || [])) {
          const tag = String(child.tagName || "").toUpperCase();
          if (tag === "BUTTON" || tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "A") {
            if (child.disabled !== true) nodes.push(child);
          }
          walk(child);
        }
      };
      walk(dialog);
      return nodes;
    }

    function trapTabKey(dialog, event) {
      const nodes = dialogFocusables(dialog);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      const inside = active && typeof dialog.contains === "function" ? dialog.contains(active) : false;
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          if (typeof last.focus === "function") last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        if (typeof first.focus === "function") first.focus();
      }
    }

    function restoreFocus(element) {
      if (!element || typeof element.focus !== "function") return;
      try {
        element.focus();
      } catch {
        /* the trigger may be gone */
      }
    }

    // ---------------------------------------------------------------------
    // Utilities / lifecycle
    // ---------------------------------------------------------------------

    function cssEscape(value) {
      if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
      return String(value).replace(/["\\]/g, "\\$&");
    }

    function injectStyle() {
      if (styleEl) return;
      styleEl = document.createElement("style");
      styleEl.id = MARK + "-style";
      styleEl.textContent = CSS;
      document.head.append(styleEl);
    }

    function observe() {
      if (observer) return;
      observer = new MutationObserver((records) => {
        if (disposed) return;
        if (applying) {
          applyQueued = true;
          return;
        }
        for (const record of records) {
          if (record.type !== "childList") continue;
          // Our own group headers live in a plugin container; appending or
          // removing them must not schedule another layout pass.
          const target = record.target;
          if (
            target &&
            typeof target.closest === "function" &&
            target.closest("[data-dsh-st-container]")
          ) {
            continue;
          }
          let structural = false;
          for (const list of [record.addedNodes, record.removedNodes]) {
            for (const node of list || []) {
              // Text-only mutations do not change the row structure.
              if (node && node.nodeType === 1) {
                structural = true;
                break;
              }
            }
            if (structural) break;
          }
          if (structural) {
            scheduleApply();
            return;
          }
        }
      });
      attachObserverTarget();
    }

    /**
     * Keep the observer on the sidebar tree instead of document.body so
     * typing in the chat does not re-run the sidebar layout. Fall back to body
     * until the sidebar is mounted, and retry attaching from applyNow.
     */
    function attachObserverTarget() {
      if (!observer) return;
      let target = document.body;
      try {
        const tree = document.querySelector('[role="tree"]');
        if (tree) target = tree.parentElement || tree;
      } catch {
        target = document.body;
      }
      if (observer.__dshSessionTreeTarget === target) return;
      observer.disconnect();
      observer.observe(target, { childList: true, subtree: true });
      observer.__dshSessionTreeTarget = target;
    }

    function cleanup() {
      disposed = true;
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (historyShortcutDisposer) {
        try {
          historyShortcutDisposer();
        } catch {
          /* ignore */
        }
        historyShortcutDisposer = null;
      }
      clearHistory();
      replaying = false;
      if (storageHandler) {
        window.removeEventListener("storage", storageHandler);
        storageHandler = null;
      }
      for (const [section, ui] of Array.from(sectionUis.entries())) disposeSectionUi(section, ui);
      for (const dialog of dialogEls.splice(0)) dialog.remove();
      if (toastElsHost) {
        toastElsHost.remove();
        toastElsHost = null;
      }
      if (toastEl) {
        toastEl.remove();
        toastEl = null;
      }
      if (styleEl) {
        styleEl.remove();
        styleEl = null;
      }
      editing = null;
      expandedAttempted.clear();
      autoExpandWarned.clear();
      expandAttempts.clear();
      expanding.clear();
      sectionUis.clear();
      if (hostSaveTimer !== null) {
        clearTimeout(hostSaveTimer);
        hostSaveTimer = null;
      }
      if (hydrateRetryTimer !== null) {
        clearTimeout(hydrateRetryTimer);
        hydrateRetryTimer = null;
      }
      hydrateGeneration += 1;
      hostRpc = null;
      hostMode = false;
      hostSaving = false;
      hostSaveQueued = false;
      hostSaveWarned = false;
      hostLoaded = false;
      hostRevision = 0;
      hostUnavailableWarned = false;
      dirty = false;
      applyQueued = false;
      if (window.__DSH_SESSION_TREE_INSTANCE__ === instance) {
        delete window.__DSH_SESSION_TREE_INSTANCE__;
        delete window.__DSH_SESSION_TREE__;
      }
    }

    function apply(ctx) {
      debug("ST apply:start");
      if (window.__DSH_SESSION_TREE_INSTANCE__) {
        try {
          window.__DSH_SESSION_TREE_INSTANCE__.dispose();
        } catch {
          /* ignore a stale instance */
        }
      }
      if (!document.body) {
        debug("ST apply: no body", true);
        return;
      }
      ctxRef = ctx;
      state = loadState();
      injectStyle();
      observe();

      // Context menus are optional for the first paint: apply immediately so
      // the tree renders even if the menu service has not activated yet.
      try {
        ctx.inject(["contextMenus"], (scope) => {
          try {
            installContextMenus(scope);
            debug("ST menus:on");
          } catch (error) {
            console.error("[" + MARK + "] context menus failed", error);
          }
        });
      } catch (error) {
        console.warn("[" + MARK + "] context menu service unavailable", error);
      }

      // Host persistence is optional: the tree keeps working from
      // localStorage until the authenticated Connection RPC is available.
      try {
        ctx.inject(["connection"], (scope) => {
          try {
            const connection = scope.connection || (typeof scope.get === "function" ? scope.get("connection") : undefined);
            const rpc = connection && connection.rpc;
            if (rpc && typeof rpc.call === "function") void hydrateFromHost(rpc);
          } catch (error) {
            console.warn("[" + MARK + "] host connection unavailable", error);
          }
        });
      } catch (error) {
        console.warn("[" + MARK + "] connection service unavailable", error);
      }

      storageHandler = (event) => {
        if (event.key !== STORAGE_KEY) return;
        state = loadState();
        // Another tab wrote a newer tree; do not let a late host hydrate
        // overwrite it with an older snapshot.
        dirty = true;
        clearHistory();
        scheduleApply();
      };
      window.addEventListener("storage", storageHandler);
      installHistoryShortcuts();

      instance.dispose = cleanup;
      window.__DSH_SESSION_TREE_INSTANCE__ = instance;
      window.__DSH_SESSION_TREE__ = {
        get state() {
          return state;
        },
        get hostMode() {
          return hostMode;
        },
        get hostLoaded() {
          return hostLoaded;
        },
        apply: applyNow,
        createGroup,
        moveSession,
        moveGroup,
        expandAllSessions,
        exportData,
        exportJson,
        importData: pickImportFile,
        importJson: importDataFromText,
        flushHostSave,
        reset: resetAllGroups,
        undo,
        redo,
        canUndo,
        canRedo,
        clearHistory,
        get history() {
          return { past: historyPast.length, future: historyFuture.length, limit: HISTORY_LIMIT };
        },
      };

      ctx.effect(() => () => cleanup(), MARK + ": sidebar tree");
      scheduleApply();

      setTimeout(() => {
        if (disposed) return;
        debug("ST ready · apply");
        for (const wsId of Object.keys(state.workspaces)) {
          if (state.workspaces[wsId]?.groups?.length) maybeExpandAll(wsId);
        }
        expandGroupedOverflows();
      }, 300);

      // The first paint can precede both the native overflow row and the
      // asynchronous host-state hydration. Retry a few times instead of
      // leaving every grouped session behind "show more" after a restart.
      for (const wait of [1200, 3000]) {
        setTimeout(() => {
          if (disposed) return;
          for (const wsId of Object.keys(state.workspaces)) {
            if (state.workspaces[wsId]?.groups?.length) maybeExpandAll(wsId);
          }
          expandGroupedOverflows();
        }, wait);
      }

      console.info("[" + MARK + "] ready");
    }

    debug("ST module · waiting for apply");
    exports.apply = apply;
    exports.inject = [];
    return module.exports;
  },
});
