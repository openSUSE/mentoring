(function ($) {
  'use strict';

  var GITHUB_ORG = 'openSUSE';
  var GITHUB_REPO = 'mentoring';
  var PER_PAGE = 100;
  var MAX_PAGES = 10;

  // Labels that describe an issue but do not name a project. An issue that
  // only carries these labels is not presented as a mentoring project.
  var META_LABELS = [
    'bug',
    'dependencies',
    'duplicate',
    'enhancement',
    'gsoc',
    'help wanted',
    'invalid',
    'question',
    'rgsc'
  ];

  // Issues are fetched once per URL, even when several project sections use
  // the same API endpoint.
  var issueCache = {};

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeLabel(name) {
    return $.trim(String(name || '')).toLowerCase();
  }

  function getSizeLabel(name) {
    var normalized = normalizeLabel(name);

    if (normalized.indexOf('small') !== -1) {
      return { text: 'Small', className: 'badge-success' };
    }
    if (normalized.indexOf('medium') !== -1) {
      return { text: 'Medium', className: 'badge-warning' };
    }
    // The repository also uses the misspelled "Larged Sized Project" label.
    if (normalized.indexOf('large') !== -1) {
      return { text: 'Large', className: 'badge-danger' };
    }

    return null;
  }

  function isMetaLabel(name) {
    return getSizeLabel(name) !== null || META_LABELS.indexOf(normalizeLabel(name)) !== -1;
  }

  function projectLabelNames(raw) {
    var names = String(raw || '').split(',');
    var result = [];

    for (var i = 0; i < names.length; i++) {
      var name = normalizeLabel(names[i]);
      if (name) {
        result.push(name);
      }
    }

    return result;
  }

  function issueMatchesLabels(issueLabels, rawProjectLabels) {
    var wanted = projectLabelNames(rawProjectLabels);
    if (!wanted.length) {
      return false;
    }

    for (var i = 0; i < issueLabels.length; i++) {
      if (wanted.indexOf(normalizeLabel(issueLabels[i].name)) !== -1) {
        return true;
      }
    }

    return false;
  }

  function hasProjectLabel(issueLabels) {
    for (var i = 0; i < issueLabels.length; i++) {
      if (!isMetaLabel(issueLabels[i].name)) {
        return true;
      }
    }

    return false;
  }

  function githubLabelUrl(name) {
    return 'https://github.com/' + GITHUB_ORG + '/' + GITHUB_REPO + '/issues?q=' +
      encodeURIComponent('is:issue label:"' + name + '"');
  }

  function renderLabelBadge(label) {
    var name = label && label.name;
    if (!name) {
      return '';
    }

    var size = getSizeLabel(name);
    var className = size
      ? size.className
      : (normalizeLabel(name) === 'gsoc' ? 'badge-info' : 'badge-secondary');
    var text = size ? size.text : name;

    return '<a class="badge ' + className + ' mr-1 mb-1" href="' +
      escapeHtml(githubLabelUrl(name)) + '" target="_blank" rel="noopener" ' +
      'title="View issues labeled &quot;' + escapeHtml(name) + '&quot; on GitHub">' +
      escapeHtml(text) + '</a>';
  }

  function renderLabels(labels) {
    if (!labels || !labels.length) {
      return '';
    }

    var badges = [];
    for (var i = 0; i < labels.length; i++) {
      badges.push(renderLabelBadge(labels[i]));
    }

    return '<div class="issue-labels mt-1">' + badges.join('') + '</div>';
  }

  function renderIssueRow(issue) {
    var mentor = issue.assignee ? issue.assignee.login : (issue.user ? issue.user.login : '');
    var mentorUrl = issue.assignee
      ? issue.assignee.html_url
      : (issue.user ? issue.user.html_url : 'https://github.com/' + GITHUB_ORG);

    var mentorHtml = mentor
      ? '<small class="text-muted d-block">with <a href="' + escapeHtml(mentorUrl) + '">@' +
        escapeHtml(mentor) + '</a></small>'
      : '';

    return '<div class="list-group-item">' +
      '<div class="d-flex justify-content-between align-items-center flex-wrap">' +
        '<span class="mr-2">' +
          '<a href="#issueModal' + issue.number + '" data-toggle="modal">' +
            escapeHtml(issue.title) +
          '</a>' +
          mentorHtml +
        '</span>' +
        '<a href="' + escapeHtml(issue.html_url) + '" ' +
          'class="btn btn-success btn-sm text-nowrap mt-1">More Details</a>' +
      '</div>' +
      renderLabels(issue.labels) +
    '</div>';
  }

  function renderMarkdown(text) {
    if (!text || typeof text !== 'string') {
      return '<p><em>No description provided.</em></p>';
    }

    try {
      if (window.markdown && typeof window.markdown.toHTML === 'function') {
        var html = window.markdown.toHTML(text);
        if (typeof html === 'string' && html.length) {
          return html;
        }
      }
    } catch (error) {
      // Fall through to plain text below.
    }

    return '<pre>' + escapeHtml(text) + '</pre>';
  }

  function renderGsocHint(labels) {
    for (var i = 0; i < labels.length; i++) {
      if (normalizeLabel(labels[i].name) === 'gsoc') {
        return '<p class="mt-3"><span class="badge badge-info">GSoC</span> ' +
          'This project can be done as part of ' +
          '<a href="/gsoc/">Google Summer of Code</a>.</p>';
      }
    }

    return '';
  }

  function renderIssueModal(issue) {
    var labels = issue.labels || [];

    return '<div class="modal fade" id="issueModal' + issue.number + '" tabindex="-1" ' +
        'role="dialog" aria-hidden="true">' +
      '<div class="modal-dialog modal-lg" role="document">' +
        '<div class="modal-content">' +
          '<div class="modal-header">' +
            '<h4 class="mb-0">' + escapeHtml(issue.title) + '</h4>' +
            '<button type="button" class="close" data-dismiss="modal" aria-label="Close">' +
              '<span aria-hidden="true">&times;</span>' +
            '</button>' +
          '</div>' +
          '<div class="modal-body">' +
            renderMarkdown(issue.body) +
            renderGsocHint(labels) +
            renderLabels(labels) +
            '<a href="' + escapeHtml(issue.html_url) + '" ' +
              'class="btn btn-success btn-lg mt-3">More Details</a>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function fetchAllIssues(url) {
    if (issueCache[url]) {
      return issueCache[url];
    }

    var deferred = $.Deferred();
    var issues = [];
    issueCache[url] = deferred.promise();

    function fetchPage(page) {
      var separator = url.indexOf('?') === -1 ? '?' : '&';

      $.ajax({
        url: url + separator + 'per_page=' + PER_PAGE + '&page=' + page,
        type: 'GET',
        dataType: 'json'
      }).done(function (data, status, xhr) {
        if ($.isArray(data)) {
          issues = issues.concat(data);
        }

        var linkHeader = xhr.getResponseHeader('Link') || '';
        var hasNextPage = /rel="next"/.test(linkHeader) ||
          ($.isArray(data) && data.length === PER_PAGE);

        if (hasNextPage && page < MAX_PAGES) {
          fetchPage(page + 1);
        } else {
          deferred.resolve(issues);
        }
      }).fail(function (xhr) {
        // If a later page fails, keep the issues that were already loaded.
        if (page > 1 && issues.length) {
          deferred.resolve(issues);
        } else {
          deferred.reject(xhr);
        }
      });
    }

    fetchPage(1);
    return deferred.promise();
  }

  function placeholderFor($list) {
    var id = $list.attr('data-placeholder-id');
    var element = id ? document.getElementById(id) : null;
    return element ? $(element) : $();
  }

  function appendIssueTo($list, row) {
    $list.find('.list-group').append(row);
    $list.show();
    placeholderFor($list).remove();
  }

  function showEmptyState($lists, displayedCount) {
    $lists.each(function () {
      var $list = $(this);
      if ($list.find('.list-group-item').length > 0) {
        return;
      }

      $list.hide();

      var message = displayedCount === 0
        ? 'There are no open project ideas right now. ' +
          '<a href="https://github.com/' + GITHUB_ORG + '/' + GITHUB_REPO +
          '/issues">Browse the issues on GitHub</a> or check back soon.'
        : 'No open projects in this area right now. ' +
          '<a href="https://github.com/' + GITHUB_ORG + '/' + GITHUB_REPO +
          '/issues?q=' + encodeURIComponent('is:issue is:open') +
          '">Browse all open project ideas on GitHub</a>.';

      placeholderFor($list).html(message);
    });
  }

  function renderIssues($lists, issues) {
    var $fallback = $lists.filter('[data-fallback="true"]').first();
    var displayedCount = 0;
    var renderedModals = {};

    for (var i = 0; i < issues.length; i++) {
      var issue = issues[i];

      // The issues endpoint also returns pull requests.
      if (!issue || issue.pull_request) {
        continue;
      }

      var labels = issue.labels || [];

      // Only issues that carry labels are project ideas.
      if (!labels.length) {
        continue;
      }

      var row = renderIssueRow(issue);
      var matched = false;

      $lists.each(function () {
        var $list = $(this);
        if ($fallback.length && $list.is($fallback)) {
          return;
        }
        if (!issueMatchesLabels(labels, $list.attr('data-project-labels'))) {
          return;
        }

        appendIssueTo($list, row);
        matched = true;
        displayedCount++;
      });

      // Project labels without a dedicated section (e.g. a newly introduced
      // project) are still listed in the fallback section.
      if (!matched && $fallback.length && hasProjectLabel(labels)) {
        appendIssueTo($fallback, row);
        matched = true;
        displayedCount++;
      }

      if (matched && !renderedModals[issue.number]) {
        renderedModals[issue.number] = true;
        $('footer').after(renderIssueModal(issue));
      }
    }

    showEmptyState($lists, displayedCount);
  }

  function showError($lists, xhr) {
    var message = 'Could not load projects right now. ';

    if (xhr && (xhr.status === 403 || xhr.status === 429)) {
      message += 'The GitHub API rate limit was reached. ';
    }

    message += '<a href="https://github.com/' + GITHUB_ORG + '/' + GITHUB_REPO +
      '/issues">Browse our project issues on GitHub</a>.';

    $lists.each(function () {
      var $list = $(this).hide();
      placeholderFor($list).html(message);
    });
  }

  function initProjectLists() {
    var $lists = $('.github-list[data-project-labels]');
    if (!$lists.length) {
      return;
    }

    var urls = [];
    $lists.each(function () {
      var url = $(this).attr('data-url');
      if (url && urls.indexOf(url) === -1) {
        urls.push(url);
      }
    });

    $.each(urls, function (index, url) {
      var $group = $lists.filter(function () {
        return $(this).attr('data-url') === url;
      });

      fetchAllIssues(url)
        .done(function (issues) {
          renderIssues($group, issues);
        })
        .fail(function (xhr) {
          showError($group, xhr);
        });
    });
  }

  $(document).ready(function () {
    initProjectLists();
  });

  $(document).on('click', '.close', function () {
    $(this).parents('.show').removeAttr('style');
    $(this).parents('.show').toggleClass('show');
    $('body').toggleClass('modal-open');
    $('body').removeAttr('style');
    $('nav').removeAttr('style');
    $('.modal-backdrop').remove();
  });
})(jQuery);
